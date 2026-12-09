"""B7 HTTP -> signed RPC -> local PostgreSQL checks. Admin SQL only prepares immutable quiz fixtures."""
import base64
import copy
import json
import os
import unittest
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import httpx
import psycopg
from psycopg.types.json import Jsonb
from fastapi.testclient import TestClient
from backend.app.core import contract
from backend.app.core.config import Settings
from backend.app.main import create_app
from backend.tests.integration import test_http_local_supabase as local

class RevisionLocalTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if any(not os.environ.get(x) for x in local.REQUIRED):
            raise unittest.SkipTest('Local Supabase not configured')
        cls.f=local.LocalSupabaseHttp();cls.f.setUpClass()

    def setUp(self):
        with psycopg.connect(os.environ['F1_DB_TEST_DSN']) as db:
            db.execute("set local session_replication_role = 'replica'")
            db.execute(
                "update app_private.materials set created_at = created_at - interval '2 days' "
                "where created_at > clock_timestamp() - interval '1 day'"
            )

    def client(self,transport=None):
        f=self.f
        settings=Settings(supabase_url=f.url,supabase_publishable_key=f.publishable,
            rpc_signing_key_id=f.key_id,rpc_signing_secret_base64=base64.b64encode(f.secret).decode())
        return TestClient(create_app(settings,rpc_transport=transport))

    def ok(self,response):
        self.assertEqual(response.status_code,200,response.text)
        return response.json()

    def fixture(self,app,large=False):
        conv=str(uuid4());text=('TCP UDP source. '*9000) if large else 'TCP connection. UDP datagrams.'
        uploaded=self.ok(self.f.post(app,'/v1/assessment/materials',dict(schema_version='1.1',conversation_id=conv,
            filename='b7.md',mime_type='text/markdown',content_base64=base64.b64encode(text.encode()).decode(),topics=['TCP'])))['data']
        material=uploaded['material']['material_id'];chunks=uploaded['chunks'];uid=self.f.users['a'][1]
        count=6 if large else 1;qids=[]
        if large:self.assertGreaterEqual(len(chunks),60)
        with psycopg.connect(os.environ['F1_DB_TEST_DSN'],autocommit=True) as db:
            for i in range(count):
                qid=str(uuid4());qids.append(qid);sources=chunks[i*10:(i+1)*10] if large else chunks[:1]
                db.execute("insert into app_private.question_drafts(question_id,user_id,conversation_id,material_id,topic,question_type,stem,options,answer_key,source_chunk_ids,prompt_version) values(%s,%s,%s,%s,'TCP','MCQ','TCP?',%s,'A',%s,'b7-test')",
                    (qid,uid,conv,material,Jsonb([dict(option_id='A',text='TCP'),dict(option_id='B',text='UDP')]),Jsonb([c['chunk_id'] for c in sources])))
                for order,c in enumerate(sources):
                    db.execute('insert into app_private.question_draft_sources(question_id,chunk_id,user_id,material_id,source_order) values(%s,%s,%s,%s,%s)',(qid,c['chunk_id'],uid,material,order))
                db.execute("update app_private.question_drafts set status='VERIFIED',version=2,verified_at=clock_timestamp() where question_id=%s",(qid,))
        body=dict(schema_version='1.1',conversation_id=conv,material_id=material,topic='TCP',suggested_minutes=45,priority=0.5)
        return body,qids,chunks

    def submit(self,app,body,qids,selected='B'):
        attempt=self.ok(self.f.post(app,'/v1/assessment/attempts',dict(schema_version='1.1',material_id=body['material_id'],question_ids=qids,origin='MANUAL',session_outcome_id=None)))['data']['attempt_id']
        if selected is not None:
            for qid in qids:
                self.ok(app.put(f'/v1/assessment/attempts/{attempt}/responses/{qid}',json=dict(schema_version='1.1',selected_option_id=selected),headers=self.f.auth('a',**{'Idempotency-Key':f'it-{uuid4().hex}'})))
        self.ok(self.f.post(app,f'/v1/assessment/attempts/{attempt}/submit',dict(schema_version='1.1')))
        return attempt

    def seed_historical_invalid_attempt(self,app,body,qids,selected='Z'):
        attempt=self.ok(self.f.post(app,'/v1/assessment/attempts',dict(schema_version='1.1',material_id=body['material_id'],question_ids=qids,origin='MANUAL',session_outcome_id=None)))['data']['attempt_id']
        for qid in qids:
            saved=self.ok(app.put(f'/v1/assessment/attempts/{attempt}/responses/{qid}',json=dict(schema_version='1.1',selected_option_id=selected),headers=self.f.auth('a',**{'Idempotency-Key':f'it-{uuid4().hex}'})))
            self.assertEqual(saved['data']['validity'],'INVALID')
        uid=self.f.users['a'][1]
        with psycopg.connect(os.environ['F1_DB_TEST_DSN'],autocommit=True) as db:
            db.execute(
                "update app_private.quiz_responses set validity='INVALID',is_correct=null,graded_at=clock_timestamp() "
                "where attempt_id=%s and user_id=%s",
                (attempt,uid),
            )
            db.execute(
                "update app_private.quiz_attempts set status='SUBMITTED',valid_response_count=0,correct_count=0,"
                "incorrect_count=0,omitted_count=%s,score_percent=null,submitted_at=clock_timestamp() "
                "where attempt_id=%s and user_id=%s",
                (len(qids),attempt,uid),
            )
        return attempt

    def decide(self,app,body,ref,decision='APPROVE',key=None,who='a'):
        return self.f.post(app,'/v1/decisions',dict(schema_version='1.1',conversation_id=body['conversation_id'],action_reference=ref,decision=decision),key=key,who=who)

    def snapshot(self,body):
        with psycopg.connect(os.environ['F1_DB_TEST_DSN']) as db:
            uid=self.f.users['a'][1]
            return tuple(db.execute('select (select count(*) from app_private.academic_tasks where user_id=%s),(select count(*) from app_private.study_plans where user_id=%s),(select schedule_revision from app_private.user_profiles where user_id=%s)',(uid,uid,uid)).fetchone())

    def test_handoff_patch_confirm_and_snapshot_after_restart(self):
        with self.client() as app:
            body,qids,chunks=self.fixture(app);attempt=self.submit(app,body,qids);before=self.snapshot(body)
            key=f'it-{uuid4().hex}';created=self.ok(self.f.post(app,'/v1/assessment/recommendations',body,key=key));ref=created['action_reference']
            tampered=self.decide(app,body,{**ref,'target_id':str(uuid4())})
            self.assertEqual(tampered.status_code,409,tampered.text)
            self.assertEqual(tampered.json()['error']['code'],'APPROVAL_REQUIRED')
            rec=created['result']['data']['revision_recommendation'];self.assertEqual(rec['evidence']['attempt_ids'],[attempt])
            self.assertEqual(rec['evidence']['graded_question_count'],1);self.assertEqual(rec['evidence']['error_count'],1);self.assertEqual(rec['confidence_limit']['level'],'LOW')
            replay=self.ok(self.f.post(app,'/v1/assessment/recommendations',body,key=key));self.assertEqual(replay['result']['data'],created['result']['data'])
            self.assertEqual(self.f.post(app,'/v1/assessment/recommendations',{**body,'priority':1},key=key).status_code,409)
            self.assertEqual(self.f.post(app,'/v1/assessment/recommendations',body,who='b').status_code,404)
            self.submit(app,body,qids,selected='A')
        with self.client() as app:
            review=self.ok(self.f.post(app,f"/v1/actions/{ref['action_id']}/review",dict(schema_version='1.1',conversation_id=body['conversation_id'],expected_action_version=ref['action_version'])))
            self.assertEqual(review['result']['data']['revision_recommendation']['evidence'],rec['evidence'])
            accepted=self.ok(self.decide(app,body,review['action_reference']));self.assertEqual(accepted['state'],'NEEDS_CLARIFICATION')
            pres=accepted['result']['data'];self.assertEqual(pres['revision_recommendation']['status'],'ACCEPTED');self.assertEqual(self.snapshot(body),before)
            blocked=self.f.post(app,'/v1/assessment/recommendations',body)
            self.assertEqual(blocked.status_code,409,blocked.text)
            self.assertEqual(blocked.json()['error']['code'],'ACTION_REVIEW_REQUIRED')
            candidate=pres['candidate'];action=pres['pending_action']
            partial=dict(schema_version='1.1',conversation_id=body['conversation_id'],expected_action_version=action['version'],expected_candidate_version=candidate['version'],candidate_patch={'start_at':'2027-03-01T01:00:00Z'})
            patched=self.ok(self.f.post(app,f"/v1/actions/{action['action_id']}/review",partial));self.assertEqual(patched['state'],'NEEDS_CLARIFICATION')
            self.assertIsNone(patched['result']['data']['candidate']['slots'].get('deadline_at'))
            pres=patched['result']['data'];patch={**partial,'expected_action_version':pres['pending_action']['version'],'expected_candidate_version':pres['candidate']['version'],'candidate_patch':{'deadline_at':'2027-03-02T01:00:00Z'}}
            patchkey=f'it-{uuid4().hex}';ready=self.ok(self.f.post(app,f"/v1/actions/{action['action_id']}/review",patch,key=patchkey))
            self.assertEqual(ready['state'],'AWAITING_APPROVAL');self.assertEqual(self.snapshot(body),before)
            repeated=self.ok(self.f.post(app,f"/v1/actions/{action['action_id']}/review",patch,key=patchkey));self.assertEqual(repeated['action_reference'],ready['action_reference'])
            self.assertEqual(self.f.post(app,f"/v1/actions/{action['action_id']}/review",patch).status_code,409)
            final=self.ok(self.decide(app,body,ready['action_reference']));self.assertEqual(final['state'],'SUCCEEDED')
            after=self.snapshot(body);self.assertEqual(after,(before[0]+1,before[1],before[2]+1))
            replayed_create=self.f.post(app,'/v1/assessment/recommendations',body,key=key)
            self.assertEqual(replayed_create.status_code,200,replayed_create.text)
            self.assertEqual(replayed_create.headers['Idempotency-Replayed'],'true')
            replayed_json=replayed_create.json()
            self.assertEqual(replayed_json['result']['data'],created['result']['data'])
            self.assertEqual(replayed_json['action_reference'],ref)
            concluded_review=self.f.post(app,f"/v1/actions/{ref['action_id']}/review",dict(schema_version='1.1',conversation_id=body['conversation_id'],expected_action_version=ready['action_reference']['action_version']))
            self.assertEqual(concluded_review.status_code,409,concluded_review.text)
            self.assertEqual(self.decide(app,body,ref).status_code,409)
            self.assertEqual(self.decide(app,body,ready['action_reference']).status_code,409)
            self.assertEqual(self.f.post(app,f"/v1/actions/{action['action_id']}/review",patch).status_code,409)  # a patch cannot reopen a completed action
            self.assertEqual(self.snapshot(body),after)
            with psycopg.connect(os.environ['F1_DB_TEST_DSN']) as db:
                self.assertEqual(db.execute('select count(*) from app_private.task_candidates where conversation_id=%s',(body['conversation_id'],)).fetchone()[0],1)

    def test_no_data_omitted_invalid_correct_and_foreign_material(self):
        with self.client() as app:
            body,qids,_=self.fixture(app)
            legacy_invalid=self.seed_historical_invalid_attempt(app,body,qids,'Z')
            self.assertEqual(self.f.post(app,'/v1/assessment/recommendations',body).status_code,422)
            inv_stats=self.ok(app.get('/v1/assessment/topics/stats',params={'material_id':body['material_id']},headers=self.f.auth('a')))
            self.assertEqual(inv_stats['data']['items'][0]['status'],'INSUFFICIENT_DATA')
            self.assertEqual((inv_stats['data']['items'][0]['graded_question_count'],inv_stats['data']['items'][0]['valid_response_count'],inv_stats['data']['items'][0]['error_count']),(0,0,0))
            self.assertIsNone(inv_stats['data']['items'][0]['last_attempt_at'])
            self.submit(app,body,qids,'A')
            response=self.f.post(app,'/v1/assessment/recommendations',body)
            self.assertEqual(response.status_code,422,response.text)
            stats=self.ok(app.get('/v1/assessment/topics/stats',params={'material_id':body['material_id']},headers=self.f.auth('a')))
            self.assertEqual(stats['data']['items'][0]['graded_question_count'],1)
            self.assertEqual(stats['data']['items'][0]['valid_response_count'],1)
            self.assertEqual(stats['data']['items'][0]['error_count'],0)
            other,_,_=self.fixture(app);self.assertEqual(self.f.post(app,'/v1/assessment/recommendations',other).status_code,422)
            # Owned READY material is accessible across conversations (migration 202612020001);
            # returns 422 here with no wrong/omitted answers, while foreign owner / unknown material still return 404.
            self.assertEqual(self.f.post(app,'/v1/assessment/recommendations',{**body,'conversation_id':str(uuid4())}).status_code,422)
            self.assertEqual(self.f.post(app,'/v1/assessment/recommendations',body,who='b').status_code,404)
            self.assertEqual(self.f.post(app,'/v1/assessment/recommendations',{**body,'material_id':str(uuid4())}).status_code,404)
            omitted_attempt=self.submit(app,body,qids,None)
            made=self.ok(self.f.post(app,'/v1/assessment/recommendations',body))
            ev=made['result']['data']['revision_recommendation']['evidence']
            self.assertEqual((ev['graded_question_count'],ev['valid_response_count'],ev['error_count']),(2,1,1))
            self.assertIn(omitted_attempt,ev['attempt_ids'])
            self.assertNotIn(legacy_invalid,ev['attempt_ids'])
            self.ok(self.decide(app,body,made['action_reference'],'REJECT'))

    def test_recent_fifty_ties_source_cap_and_no_join_multiplication(self):
        with self.client() as app:
            body,qids,chunks=self.fixture(app,large=True);uid=self.f.users['a'][1];ids=[]
            # Fixed timestamp deliberately tests attempt_id as the tie-breaker. Every DB trigger stays enabled.
            with psycopg.connect(os.environ['F1_DB_TEST_DSN'],autocommit=True) as db:
                for _ in range(51):
                    aid=str(uuid4());ids.append(aid)
                    db.execute("insert into app_private.quiz_attempts(attempt_id,user_id,material_id,origin,question_ids,total_questions,omitted_count) values(%s,%s,%s,'MANUAL',%s,%s,%s)",(aid,uid,body['material_id'],Jsonb(qids),len(qids),len(qids)))
                    for qid in qids:
                        db.execute("insert into app_private.quiz_responses(response_id,user_id,attempt_id,question_id,selected_option_id,validity,is_correct,graded_at) values(%s,%s,%s,%s,'B','VALID',false,'2026-11-18T00:00:00Z')",(str(uuid4()),uid,aid,qid))
                    db.execute("update app_private.quiz_attempts set status='SUBMITTED',valid_response_count=%s,incorrect_count=%s,omitted_count=0,score_percent=0,submitted_at='2026-11-18T00:00:00Z' where attempt_id=%s",(len(qids),len(qids),aid))
            made=self.ok(self.f.post(app,'/v1/assessment/recommendations',body));rec=made['result']['data']['revision_recommendation'];e=rec['evidence']
            self.assertEqual(e['attempt_ids'],sorted(ids,reverse=True)[:50]);self.assertEqual((e['graded_question_count'],e['valid_response_count'],e['error_count'],e['error_rate']),(300,300,300,1))
            self.assertEqual(e['chunk_ids'],[c['chunk_id'] for c in sorted(chunks[:60],key=lambda c:(c['page'],c['chunk_index'],c['chunk_id']))[:50]])
            self.assertTrue(any('50 đoạn' in x for x in rec['confidence_limit']['limitations']));self.assertTrue(any('lặp' in x for x in rec['confidence_limit']['limitations']))
            stats=self.ok(app.get('/v1/assessment/topics/stats',params={'material_id':body['material_id']},headers=self.f.auth('a')))
            self.assertEqual(stats['data']['items'][0]['graded_question_count'],306)
            self.assertEqual(stats['data']['items'][0]['valid_response_count'],306)
            rejected=self.ok(self.decide(app,body,made['action_reference'],'REJECT'))
            self.assertEqual(made['result']['data']['revision_recommendation']['status'],'PROPOSED')
            self.assertEqual(rejected['state'],'SUCCEEDED')
            self.assertIsNone(rejected['result']['data']['candidate'])
            self.assertEqual(rejected['result']['data']['revision_recommendation']['status'],'REJECTED')
            with psycopg.connect(os.environ['F1_DB_TEST_DSN']) as db:
                self.assertEqual(db.execute('select status,candidate_id from app_private.revision_recommendations where recommendation_id=%s',(rec['recommendation_id'],)).fetchone(),('REJECTED',None))
                self.assertEqual(db.execute('select count(*) from app_private.task_candidates where conversation_id=%s',(body['conversation_id'],)).fetchone()[0],0)

    def test_decision_race_and_candidate_cancel_preserve_accepted_status(self):
        with self.client() as app:
            body,qids,_=self.fixture(app);self.submit(app,body,qids);made=self.ok(self.f.post(app,'/v1/assessment/recommendations',body));before=self.snapshot(body)
        def choose(decision):
            with self.client() as app:return self.decide(app,body,made['action_reference'],decision)
        with ThreadPoolExecutor(max_workers=2) as pool:responses=list(pool.map(choose,['APPROVE','REJECT']))
        self.assertEqual(sorted(r.status_code for r in responses),[200,409],[r.text for r in responses]);self.assertEqual(self.snapshot(body),before)
        accepted=next((r.json() for r in responses if r.status_code==200 and r.json()['state']=='NEEDS_CLARIFICATION'),None)
        if accepted is None:
            with self.client() as app:
                retry=self.ok(self.f.post(app,'/v1/assessment/recommendations',body))
                accepted=self.ok(self.decide(app,body,retry['action_reference']))
        pres=accepted['result']['data'];a=pres['pending_action'];c=pres['candidate']
        ref=dict(action_id=a['action_id'],action_version=a['version'],target_type='TASK_CANDIDATE',target_id=c['candidate_id'],target_version=c['version'])
        with self.client() as app:self.ok(self.decide(app,body,ref,'REJECT'))
        with psycopg.connect(os.environ['F1_DB_TEST_DSN']) as db:
            self.assertEqual(db.execute('select status from app_private.revision_recommendations where recommendation_id=%s',(pres['revision_recommendation']['recommendation_id'],)).fetchone()[0],'ACCEPTED')
            self.assertEqual(db.execute('select status from app_private.task_candidates where candidate_id=%s',(c['candidate_id'],)).fetchone()[0],'CANCELLED')

    def test_lost_rpc_response_retries_from_durable_domain_result(self):
        with self.client() as app:
            body,qids,_=self.fixture(app);self.submit(app,body,qids)
        lost=[False]
        def forward(request):
            with httpx.Client() as upstream:response=upstream.send(request)
            if request.url.path.endswith('/create_revision_recommendation') and response.status_code==200 and response.json().get('outcome')=='COMMITTED' and not lost[0]:
                lost[0]=True;raise httpx.ReadError('simulated response loss',request=request)
            return response
        key=f'it-{uuid4().hex}'
        with self.client(httpx.MockTransport(forward)) as app:self.assertEqual(self.f.post(app,'/v1/assessment/recommendations',body,key=key).status_code,503)
        with self.client() as app:
            restored=self.ok(self.f.post(app,'/v1/assessment/recommendations',body,key=key));self.assertEqual(restored['state'],'AWAITING_APPROVAL')
        with psycopg.connect(os.environ['F1_DB_TEST_DSN']) as db:self.assertEqual(db.execute('select count(*) from app_private.revision_recommendations where material_id=%s',(body['material_id'],)).fetchone()[0],1)


    def test_fractional_error_rate_survives_review_wire_round_trip(self):
        with self.client() as app:
            body,qids,_=self.fixture(app)
            for choice in ('B','A','A'): self.submit(app,body,qids,choice)
            made=self.ok(self.f.post(app,'/v1/assessment/recommendations',body));ref=made['action_reference']
            rate=made['result']['data']['revision_recommendation']['evidence']['error_rate']
            self.assertAlmostEqual(rate,1/3)
            reviewed=self.ok(self.f.post(app,f"/v1/actions/{ref['action_id']}/review",dict(schema_version='1.1',conversation_id=body['conversation_id'],expected_action_version=ref['action_version'])))
            self.assertEqual(reviewed['result']['data']['revision_recommendation']['evidence']['error_rate'],rate)
            self.ok(self.decide(app,body,reviewed['action_reference'],'REJECT'))

    def test_candidate_patch_and_task_approval_race_has_one_winner(self):
        with self.client() as app:
            body,qids,_=self.fixture(app);self.submit(app,body,qids)
            made=self.ok(self.f.post(app,'/v1/assessment/recommendations',body))
            handed=self.ok(self.decide(app,body,made['action_reference']))['result']['data']
            a=handed['pending_action'];c=handed['candidate']
            form=dict(schema_version='1.1',conversation_id=body['conversation_id'],expected_action_version=a['version'],expected_candidate_version=c['version'],candidate_patch=dict(start_at='2027-03-01T01:00:00Z',deadline_at='2027-03-02T01:00:00Z'))
            ready=self.ok(self.f.post(app,f"/v1/actions/{a['action_id']}/review",form));before=self.snapshot(body)
            pres=ready['result']['data'];form.update(expected_action_version=pres['pending_action']['version'],expected_candidate_version=pres['candidate']['version'],candidate_patch={'priority':1})
        def act(kind):
            with self.client() as app:
                return self.f.post(app,f"/v1/actions/{a['action_id']}/review",form) if kind=='patch' else self.decide(app,body,ready['action_reference'])
        with ThreadPoolExecutor(max_workers=2) as pool:responses=list(pool.map(act,['patch','approve']))
        self.assertEqual(sorted(r.status_code for r in responses),[200,409],[r.text for r in responses])
        after=self.snapshot(body)
        self.assertEqual(after[1],before[1]);self.assertIn(after[0]-before[0],(0,1));self.assertEqual(after[2]-before[2],after[0]-before[0])

    def _ten_question_fixture(self, app):
        conv = str(uuid4())
        text = 'TCP UDP source. ' * 2000
        uploaded = self.ok(self.f.post(app, '/v1/assessment/materials', dict(
            schema_version='1.1', conversation_id=conv, filename='b7-omitted.md',
            mime_type='text/markdown', content_base64=base64.b64encode(text.encode()).decode(), topics=['TCP'],
        )))['data']
        material = uploaded['material']['material_id']
        chunks = uploaded['chunks']
        uid = self.f.users['a'][1]
        self.assertGreaterEqual(len(chunks), 12)
        tcp_qids, udp_qids = [], []
        with psycopg.connect(os.environ['F1_DB_TEST_DSN'], autocommit=True) as db:
            for i in range(10):
                qid = str(uuid4())
                tcp_qids.append(qid)
                chunk = chunks[i]
                db.execute(
                    "insert into app_private.question_drafts(question_id,user_id,conversation_id,material_id,topic,question_type,stem,options,answer_key,source_chunk_ids,prompt_version) "
                    "values(%s,%s,%s,%s,'TCP','MCQ',%s,%s,'A',%s,'b7-omitted-test')",
                    (qid, uid, conv, material, f'TCP Q{i + 1}?',
                     Jsonb([dict(option_id='A', text='TCP'), dict(option_id='B', text='UDP')]),
                     Jsonb([chunk['chunk_id']])),
                )
                db.execute(
                    'insert into app_private.question_draft_sources(question_id,chunk_id,user_id,material_id,source_order) values(%s,%s,%s,%s,0)',
                    (qid, chunk['chunk_id'], uid, material),
                )
                db.execute("update app_private.question_drafts set status='VERIFIED',version=2,verified_at=clock_timestamp() where question_id=%s", (qid,))
            for j in range(2):
                qid = str(uuid4())
                udp_qids.append(qid)
                chunk = chunks[10 + j]
                db.execute(
                    "insert into app_private.question_drafts(question_id,user_id,conversation_id,material_id,topic,question_type,stem,options,answer_key,source_chunk_ids,prompt_version) "
                    "values(%s,%s,%s,%s,'UDP','MCQ',%s,%s,'A',%s,'b7-omitted-test')",
                    (qid, uid, conv, material, f'UDP Q{j + 1}?',
                     Jsonb([dict(option_id='A', text='UDP'), dict(option_id='B', text='TCP')]),
                     Jsonb([chunk['chunk_id']])),
                )
                db.execute(
                    'insert into app_private.question_draft_sources(question_id,chunk_id,user_id,material_id,source_order) values(%s,%s,%s,%s,0)',
                    (qid, chunk['chunk_id'], uid, material),
                )
                db.execute("update app_private.question_drafts set status='VERIFIED',version=2,verified_at=clock_timestamp() where question_id=%s", (qid,))
        body = dict(schema_version='1.1', conversation_id=conv, material_id=material, topic='TCP', suggested_minutes=45, priority=0.5)
        return body, tcp_qids, udp_qids, chunks

    def test_omitted_ten_question_fixture_all_omitted_topic_isolation_and_invalid(self):
        with self.client() as app:
            body, tcp_qids, udp_qids, chunks = self._ten_question_fixture(app)
            all_qids = tcp_qids + udp_qids
            attempt = self.ok(self.f.post(app, '/v1/assessment/attempts', dict(
                schema_version='1.1', material_id=body['material_id'], question_ids=all_qids,
                origin='MANUAL', session_outcome_id=None,
            )))['data']['attempt_id']
            # 1 right, 5 wrong, 4 omitted on TCP; 2 omitted on different topic UDP (must not leak into TCP).
            self.ok(app.put(
                f'/v1/assessment/attempts/{attempt}/responses/{tcp_qids[0]}',
                json=dict(schema_version='1.1', selected_option_id='A'),
                headers=self.f.auth('a', **{'Idempotency-Key': f'it-{uuid4().hex}'}),
            ))
            for qid in tcp_qids[1:6]:
                self.ok(app.put(
                    f'/v1/assessment/attempts/{attempt}/responses/{qid}',
                    json=dict(schema_version='1.1', selected_option_id='B'),
                    headers=self.f.auth('a', **{'Idempotency-Key': f'it-{uuid4().hex}'}),
                ))
            self.ok(self.f.post(app, f'/v1/assessment/attempts/{attempt}/submit', dict(schema_version='1.1')))

            # Legacy INVALID attempt must be excluded from both graded_question_count and error_count.
            legacy_invalid = self.seed_historical_invalid_attempt(app, body, tcp_qids[:2], 'Z')

            stats_resp = self.ok(app.get('/v1/assessment/topics/stats', params={'material_id': body['material_id']}, headers=self.f.auth('a')))
            self.assertEqual(len(stats_resp['data']['items']), 1)
            item = stats_resp['data']['items'][0]
            self.assertEqual(item['topic'], 'TCP')
            self.assertEqual(item['status'], 'AVAILABLE')
            self.assertEqual((item['graded_question_count'], item['valid_response_count'], item['error_count']), (10, 6, 9))
            self.assertAlmostEqual(item['error_rate'], 0.9)
            self.assertIsNotNone(item['last_attempt_at'])
            self.assertEqual(app.get('/v1/assessment/topics/stats', params={'material_id': body['material_id']}, headers=self.f.auth('b')).status_code, 404)

            made = self.ok(self.f.post(app, '/v1/assessment/recommendations', body))
            rec = made['result']['data']['revision_recommendation']
            ev = rec['evidence']
            self.assertEqual((ev['graded_question_count'], ev['valid_response_count'], ev['error_count']), (10, 6, 9))
            self.assertAlmostEqual(ev['error_rate'], 0.9)
            self.assertEqual(ev['attempt_ids'], [attempt])
            self.assertNotIn(legacy_invalid, ev['attempt_ids'])
            expected_chunks = {chunks[i]['chunk_id'] for i in range(1, 10)}
            self.assertEqual(set(ev['chunk_ids']), expected_chunks)
            self.assertNotIn(chunks[0]['chunk_id'], ev['chunk_ids'])
            self.assertNotIn(chunks[10]['chunk_id'], ev['chunk_ids'])
            self.assertNotIn(chunks[11]['chunk_id'], ev['chunk_ids'])
            self.assertIn('9/10 câu sai hoặc bỏ qua', rec['reason_summary'])
            self.assertEqual(self.f.post(app, '/v1/assessment/recommendations', body, who='b').status_code, 404)
            self.ok(self.decide(app, body, made['action_reference'], 'REJECT'))

            # All-omitted 10/10 under one topic (+ 2 omitted on different topic UDP).
            body2, tcp_qids2, udp_qids2, chunks2 = self._ten_question_fixture(app)
            omitted_only = self.submit(app, body2, tcp_qids2 + udp_qids2, None)
            stats2 = self.ok(app.get('/v1/assessment/topics/stats', params={'material_id': body2['material_id']}, headers=self.f.auth('a')))
            item2 = stats2['data']['items'][0]
            self.assertEqual(item2['status'], 'AVAILABLE')
            self.assertEqual((item2['graded_question_count'], item2['valid_response_count'], item2['error_count']), (10, 0, 10))
            self.assertAlmostEqual(item2['error_rate'], 1.0)
            self.assertIsNotNone(item2['last_attempt_at'])

            made2 = self.ok(self.f.post(app, '/v1/assessment/recommendations', body2))
            rec2 = made2['result']['data']['revision_recommendation']
            ev2 = rec2['evidence']
            self.assertEqual((ev2['graded_question_count'], ev2['valid_response_count'], ev2['error_count']), (10, 0, 10))
            self.assertAlmostEqual(ev2['error_rate'], 1.0)
            self.assertEqual(ev2['attempt_ids'], [omitted_only])
            self.assertEqual(set(ev2['chunk_ids']), {chunks2[i]['chunk_id'] for i in range(10)})
            self.assertNotIn(chunks2[10]['chunk_id'], ev2['chunk_ids'])
            self.assertIn('10/10 câu sai hoặc bỏ qua', rec2['reason_summary'])
            reviewed2 = self.ok(self.f.post(app, f"/v1/actions/{made2['action_reference']['action_id']}/review", dict(
                schema_version='1.1', conversation_id=body2['conversation_id'],
                expected_action_version=made2['action_reference']['action_version'],
            )))
            self.assertEqual(reviewed2['result']['data']['revision_recommendation']['evidence'], ev2)
            self.ok(self.decide(app, body2, reviewed2['action_reference'], 'REJECT'))

    def test_legacy_recommendation_without_graded_question_count_roundtrips(self):
        with self.client() as app:
            body, qids, chunks = self.fixture(app)
            attempt = self.submit(app, body, qids, 'B')
            uid = self.f.users['a'][1]
            conv = body['conversation_id']
            msg_id = str(uuid4())
            action_id = str(uuid4())
            rec_id = str(uuid4())
            legacy_evidence = {
                'attempt_ids': [attempt],
                'chunk_ids': [chunks[0]['chunk_id']],
                'valid_response_count': 1,
                'error_count': 1,
                'error_rate': 1,
            }
            confidence = {
                'level': 'LOW',
                'limitations': ['Dựa trên 1 lượt trả lời hợp lệ (1 lỗi) qua 1 lượt làm bài.'],
            }
            reason = 'Ghi nhận 1/1 câu trả lời sai (100.0%) ở chủ đề "TCP". Thời lượng 45 phút và mức ưu tiên 0.5 do người dùng chọn.'
            with psycopg.connect(os.environ['F1_DB_TEST_DSN']) as db:
                db.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps({'sub': uid, 'role': 'authenticated'}),))
                db.execute("select set_config('request.jwt.claim.sub', %s, true)", (uid,))
                db.execute(
                    "insert into app_private.source_messages(message_id,user_id,conversation_id,source,role,text,received_at) "
                    "values(%s,%s,%s,'UI','USER','Legacy revision request',clock_timestamp())",
                    (msg_id, uid, conv),
                )
                db.execute(
                    "insert into app_private.pending_actions(action_id,user_id,conversation_id,intent,state,version,requires_review,draft_arguments,missing_fields,ambiguities) "
                    "values(%s,%s,%s,'ACCEPT_REVISION_RECOMMENDATION','AWAITING_APPROVAL',1,false,%s,'[]'::jsonb,'[]'::jsonb)",
                    (action_id, uid, conv, Jsonb({'recommendation_id': rec_id})),
                )
                db.execute(
                    "insert into app_private.revision_recommendations(recommendation_id,user_id,material_id,conversation_id,pending_action_id,candidate_id,assessment_version,topic,suggested_minutes,priority,reason_summary,status,evidence,confidence_limit) "
                    "values(%s,%s,%s,%s,%s,null,'1.0.0','TCP',45,0.5,%s,'PROPOSED',%s,%s)",
                    (rec_id, uid, body['material_id'], conv, action_id, reason, Jsonb(legacy_evidence), Jsonb(confidence)),
                )
                db.execute(
                    """
                    with rec as (
                        select * from app_private.revision_recommendations where recommendation_id = %s and user_id = %s
                    ), act as (
                        select * from app_private.pending_actions where action_id = %s and user_id = %s
                    ), pres as (
                        select jsonb_build_object(
                            'kind', 'ACTION_PRESENTATION',
                            'pending_action', app_private.pending_json(act),
                            'candidate', null,
                            'proposal', null,
                            'normalized_command', null,
                            'effective_policy', null,
                            'schedule_confirmation', null,
                            'revision_recommendation', app_private.revision_json(rec),
                            'revision_source_chunks', app_private.revision_source_chunks(%s, rec.evidence)
                        ) as p, act.*
                        from act, rec
                    )
                    insert into app_private.action_presentations(user_id,action_id,action_version,target_type,target_id,target_version,content_digest,presentation,source_message_id)
                    select %s, pres.action_id, pres.version, 'PENDING_ACTION', pres.action_id, pres.version,
                           app_private.presentation_digest((select a from app_private.pending_actions a where a.action_id=%s), 'PENDING_ACTION', pres.action_id, pres.version, pres.p),
                           pres.p, %s
                    from pres
                    """,
                    (rec_id, uid, action_id, uid, uid, uid, action_id, msg_id),
                )

            reviewed = self.ok(self.f.post(app, f'/v1/actions/{action_id}/review', dict(
                schema_version='1.1', conversation_id=conv, expected_action_version=1,
            )))
            rev_ev = reviewed['result']['data']['revision_recommendation']['evidence']
            self.assertNotIn('graded_question_count', rev_ev)
            self.assertEqual(rev_ev, legacy_evidence)

            approved = self.ok(self.decide(app, body, reviewed['action_reference'], 'APPROVE'))
            self.assertEqual(approved['state'], 'NEEDS_CLARIFICATION')
            acc_rec = approved['result']['data']['revision_recommendation']
            self.assertEqual(acc_rec['status'], 'ACCEPTED')
            self.assertNotIn('graded_question_count', acc_rec['evidence'])
            self.assertEqual(acc_rec['evidence'], legacy_evidence)
