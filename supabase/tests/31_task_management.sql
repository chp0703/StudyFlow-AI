-- Confirmed task update/lifecycle pgTAP. All fixtures roll back.
begin;
select no_plan();
set local search_path = public, extensions;

create function pg_temp.t_req(args jsonb, uid uuid, idem text) returns jsonb language plpgsql as $$
declare req jsonb; body jsonb; payload text; stamp timestamptz := clock_timestamp();
begin
  req := jsonb_build_object('contract_version','1.0.1','schema_version','1.1','request_id','task-update-pgtap',
    'operation','update_task','arguments',args,'attestation',null,
    'execution_context',jsonb_build_object('conversation_id',null,'idempotency_key',idem,'approval_action',null,
      'action_reference',null,'trusted_context',jsonb_build_object('request_id','task-update-pgtap',
      'message_id','e7770000-0000-4000-8000-000000000099','principal',jsonb_build_object('user_id',uid),
      'timezone','Asia/Ho_Chi_Minh','locale','vi-VN','received_at',app_private.iso(stamp))));
  body := jsonb_build_object('v',1,'key_id','task-test-key','user_id',uid,'rpc','update_task',
    'request_id','task-update-pgtap','request_digest',encode(digest(convert_to(app_private.canonical_json(req-'attestation'),'UTF8'),'sha256'),'hex'),
    'issued_at',app_private.iso(stamp),'expires_at',app_private.iso(stamp+interval '60 seconds'));
  payload := rtrim(translate(replace(encode(convert_to(app_private.canonical_json(body),'UTF8'),'base64'),E'\n',''),'+/','-_'),'=');
  return jsonb_set(req,'{attestation}',jsonb_build_object('key_id','task-test-key','payload',payload,
    'signature',encode(hmac(convert_to(payload,'UTF8'),decode(repeat('77',32),'hex'),'sha256'),'hex')));
end $$;

create function pg_temp.t_call(args jsonb, uid uuid default 'e7770000-0000-4000-8000-000000000001',
  idem text default 'task-update-key-0001') returns jsonb language plpgsql as $$
declare res jsonb; req jsonb := pg_temp.t_req(args,uid,idem);
begin
  perform set_config('request.jwt.claims',jsonb_build_object('sub',uid,'role','authenticated')::text,true);
  perform set_config('request.jwt.claim.sub',uid::text,true);
  set local role authenticated;
  select app_api.update_task(req) into res;
  reset role;
  return res;
end $$;

insert into auth.users(id) values ('e7770000-0000-4000-8000-000000000001'),('e7770000-0000-4000-8000-000000000002');
insert into app_private.rpc_attestation_keys(key_id,key_material,not_before,not_after)
values ('task-test-key',decode(repeat('77',32),'hex'),clock_timestamp()-interval '1 hour',clock_timestamp()+interval '1 hour');
insert into app_private.user_profiles(user_id,timezone,locale,scheduling_policy) values
 ('e7770000-0000-4000-8000-000000000001','Asia/Ho_Chi_Minh','vi','{"min_block_minutes":25,"max_block_minutes":90,"allow_short_final_block":true,"max_daily_minutes":240,"break_minutes":10}'),
 ('e7770000-0000-4000-8000-000000000002','Asia/Ho_Chi_Minh','vi','{"min_block_minutes":25,"max_block_minutes":90,"allow_short_final_block":true,"max_daily_minutes":240,"break_minutes":10}');
set local session_replication_role = replica;
insert into app_private.academic_tasks(task_id,user_id,candidate_id,title,description,start_at,available_from_at,
 deadline_at,deadline_precision,deadline_date,deadline_timezone,estimated_minutes,remaining_minutes,priority,color,status)
values ('e7770000-0000-4000-8000-000000000101','e7770000-0000-4000-8000-000000000001',gen_random_uuid(),'Task cũ',null,
 '2026-12-06 01:00+00','2026-12-06 01:00+00','2026-12-10 10:00+00','DATETIME',null,'Asia/Ho_Chi_Minh',120,90,0.5,'#596CF0','IN_PROGRESS');
set local session_replication_role = origin;
insert into app_private.plan_proposals(proposal_id,user_id,base_schedule_revision,generation_scope,payload,algorithm_version,policy_snapshot)
values ('e7770000-0000-4000-8000-000000000201','e7770000-0000-4000-8000-000000000001',0,'{}','{}','task-update-test','{}');
insert into app_private.study_plans(plan_id,user_id,version,source_proposal_id)
values ('e7770000-0000-4000-8000-000000000301','e7770000-0000-4000-8000-000000000001',1,'e7770000-0000-4000-8000-000000000201');
insert into app_private.study_blocks(plan_id,block_id,user_id,task_id,start_at,end_at)
values ('e7770000-0000-4000-8000-000000000301','e7770000-0000-4000-8000-000000000401','e7770000-0000-4000-8000-000000000001',
 'e7770000-0000-4000-8000-000000000101','2026-12-05 02:00+00','2026-12-05 03:00+00');
update app_private.user_profiles set current_plan_id='e7770000-0000-4000-8000-000000000301'
where user_id='e7770000-0000-4000-8000-000000000001';

create temporary table task_results(label text primary key,res jsonb);
insert into task_results values ('edit',pg_temp.t_call(jsonb_build_object('task_id','e7770000-0000-4000-8000-000000000101',
 'expected_version',1,'patch',jsonb_build_object('title','Task mới','description','Mô tả','estimated_minutes',150,'priority',1,'color','#112233'),
 'fingerprint',repeat('a',64))));
select diag((select res::text from task_results where label='edit'));
select is((select res#>>'{data,task,title}' from task_results where label='edit'),'Task mới','editable fields are persisted');
select is((select res#>>'{data,task,remaining_minutes}' from task_results where label='edit'),'120','duration change preserves 30 completed minutes');
select is((select res#>>'{data,schedule_revision}' from task_results where label='edit'),'1','scheduling change bumps the revision');
select is((select status from app_private.plan_proposals where proposal_id='e7770000-0000-4000-8000-000000000201'),'STALE','task changes invalidate pending scheduling proposals');
select is((select res#>>'{data,schedule_conflicts,0,block_id}' from task_results where label='edit'),'e7770000-0000-4000-8000-000000000401','conflicting approved blocks are reported');
select is((select count(*) from app_private.study_blocks where block_id='e7770000-0000-4000-8000-000000000401'),1::bigint,'approved study blocks are preserved unchanged');
select ok(app_private.matches_contract('UpdateTaskResult',(select res from task_results where label='edit')),'result matches the generated contract');

select is(pg_temp.t_call(jsonb_build_object('task_id','e7770000-0000-4000-8000-000000000101','expected_version',1,
 'patch',jsonb_build_object('title','stale'),'fingerprint',repeat('b',64)),'e7770000-0000-4000-8000-000000000001','task-update-key-0002')#>>'{error,code}',
 'STALE_ENTITY_VERSION','stale updates are rejected');
select is(pg_temp.t_call(jsonb_build_object('task_id','e7770000-0000-4000-8000-000000000101','expected_version',2,
 'patch',jsonb_build_object('estimated_minutes',20),'fingerprint',repeat('c',64)),'e7770000-0000-4000-8000-000000000001','task-update-key-0003')#>>'{error,code}',
 'INVALID_PARAMETER','estimate cannot discard completed work');
select is(pg_temp.t_call(jsonb_build_object('task_id','e7770000-0000-4000-8000-000000000101','expected_version',2,
 'patch',jsonb_build_object('status','COMPLETED'),'fingerprint',repeat('d',64)),'e7770000-0000-4000-8000-000000000001','task-update-key-0004')#>>'{data,task,remaining_minutes}',
 '0','completion clears remaining work');
select is(pg_temp.t_call(jsonb_build_object('task_id','e7770000-0000-4000-8000-000000000101','expected_version',3,
 'patch',jsonb_build_object('status','TODO'),'fingerprint',repeat('e',64)),'e7770000-0000-4000-8000-000000000001','task-update-key-0005')#>>'{data,task,remaining_minutes}',
 '150','reopening restores the full current estimate');
select is(pg_temp.t_call(jsonb_build_object('task_id','e7770000-0000-4000-8000-000000000101','expected_version',4,
 'patch',jsonb_build_object('title','x'),'fingerprint',repeat('f',64)),'e7770000-0000-4000-8000-000000000002','task-update-key-0006')#>>'{error,code}',
 'ENTITY_NOT_FOUND','another account cannot update the task');
select is(pg_temp.t_call(jsonb_build_object('task_id','e7770000-0000-4000-8000-000000000101','expected_version',4,
 'patch',jsonb_build_object('unsupported',true),'fingerprint',repeat('1',64)),'e7770000-0000-4000-8000-000000000001','task-update-key-0007')#>>'{error,code}',
 'INVALID_PARAMETER','unsupported fields are rejected by the contract');
insert into app_private.plan_proposals(proposal_id,user_id,base_schedule_revision,generation_scope,payload,algorithm_version,policy_snapshot)
values ('e7770000-0000-4000-8000-000000000202','e7770000-0000-4000-8000-000000000001',3,'{}','{}','task-update-test','{}');
insert into task_results values ('priority',pg_temp.t_call(jsonb_build_object('task_id','e7770000-0000-4000-8000-000000000101',
 'expected_version',4,'patch',jsonb_build_object('priority',0.1),'fingerprint',repeat('3',64)),
 'e7770000-0000-4000-8000-000000000001','task-update-key-0009'));
select is((select res#>>'{data,schedule_revision}' from task_results where label='priority'),'4','priority-only changes bump the scheduling revision');
select is((select status from app_private.plan_proposals where proposal_id='e7770000-0000-4000-8000-000000000202'),'STALE','priority-only changes invalidate pending scheduling proposals');
update app_private.academic_tasks set status='CANCELLED',remaining_minutes=0 where task_id='e7770000-0000-4000-8000-000000000101';
select is(pg_temp.t_call(jsonb_build_object('task_id','e7770000-0000-4000-8000-000000000101','expected_version',5,
 'patch',jsonb_build_object('status','TODO'),'fingerprint',repeat('2',64)),'e7770000-0000-4000-8000-000000000001','task-update-key-0008')#>>'{error,code}',
 'UNSUPPORTED_OPERATION','cancelled tasks cannot be revived');

select * from finish();
rollback;
