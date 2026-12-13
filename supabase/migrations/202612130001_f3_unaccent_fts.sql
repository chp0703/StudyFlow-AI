-- F3 Vietnamese diacritic-insensitive FTS fallback for RRF hybrid retrieval.
-- Pure-SQL IMMUTABLE helper (no external Postgres extension required).

create or replace function app_private.fold_vietnamese(p_text text) returns text
language sql immutable parallel safe set search_path = '' as $$
    select translate(
        lower(coalesce(p_text, '')),
        'àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ',
        'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd'
    );
$$;

alter table app_private.material_chunks
    add column if not exists search_vector_folded tsvector
    generated always as (to_tsvector('simple'::regconfig, app_private.fold_vietnamese(text))) stored;

create index if not exists material_chunks_search_folded
    on app_private.material_chunks using gin (search_vector_folded);

create or replace function app_private.guard_material_content() returns trigger
language plpgsql set search_path = '' as $$
declare material app_private.materials;
begin
    if tg_table_name = 'materials' then
        if tg_op = 'DELETE' and current_user = 'sf_rpc_owner' and old.learning_status is not null then
            return old;
        end if;
        if old.status = 'READY' then
            if tg_op = 'UPDATE' and current_user = 'sf_rpc_owner'
               and (to_jsonb(old) - array['learning_status','learning_error','course_label','learning_claim','learning_deadline'])
                 = (to_jsonb(new) - array['learning_status','learning_error','course_label','learning_claim','learning_deadline']) then
                return new;
            end if;
            raise exception 'READY material is immutable' using errcode = '23514';
        end if;
        if tg_op = 'UPDATE' and new.status = 'READY' and not exists (
            select 1 from app_private.material_chunks c
            where c.material_id = new.material_id and c.user_id = new.user_id and c.profile = 'assessment'
        ) then
            raise exception 'READY material needs chunks' using errcode = '23514';
        end if;
        if tg_op = 'DELETE' then return old; end if;
        return new;
    end if;

    if tg_op = 'DELETE' then
        if current_user = 'sf_rpc_owner' and exists (
            select 1 from app_private.materials m
            where m.material_id = old.material_id and m.user_id = old.user_id and m.learning_status is not null
        ) then
            return old;
        end if;
        raise exception 'Chunks are immutable' using errcode = '23514';
    end if;

    select * into material from app_private.materials m
    where m.material_id = new.material_id and m.user_id = new.user_id;
    if tg_op = 'UPDATE' then
        if current_user = 'sf_rpc_owner' and material.learning_status = 'INDEXING'
           and old.profile = 'assessment' and old.learning_ordinal is null and new.learning_ordinal is not null
           and (to_jsonb(old) - array['embedding','embedding_model','learning_ordinal','search_vector','search_vector_folded'])
             = (to_jsonb(new) - array['embedding','embedding_model','learning_ordinal','search_vector','search_vector_folded']) then
            return new;
        end if;
        raise exception 'Chunks are immutable' using errcode = '23514';
    end if;
    if material.material_id is null or new.page > material.page_count or not (material.topics ? new.topic)
       or (new.profile = 'assessment' and material.status <> 'UPLOADED')
       or (new.profile = 'learning' and material.learning_status is distinct from 'INDEXING') then
        raise exception 'Chunk provenance mismatch' using errcode = '23514';
    end if;
    return new;
end
$$;

create or replace function app_api.search_learning_material_chunks(p_request jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    err jsonb := app_private.precheck(p_request, 'search_learning_material_chunks', 'SearchLearningMaterialChunksArguments');
    args jsonb := p_request -> 'arguments';
    uid uuid := app_private.current_uid();
    v_session app_private.learning_session;
    v_emb extensions.vector(384);
    v_k integer;
    v_pool integer;
    v_query_text text;
    v_folded_query text;
    v_fts_query tsquery := null;
    v_fts_folded tsquery := null;
    v_tok text;
    v_part tsquery;
    v_chunks jsonb;
begin
    if err is not null then return err; end if;
    select s.* into v_session from app_private.learning_session s
    where s.user_id = uid and s.session_id = (args ->> 'session_id')::uuid;
    if not found then
        return app_private.error_result(p_request, 'ENTITY_NOT_FOUND', 'Learning session not found.');
    end if;

    v_emb := (args ->> 'query_embedding')::extensions.vector(384);
    if abs(extensions.vector_norm(v_emb) - 1) > 0.0001 then
        return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Query embedding must be L2-normalized.');
    end if;

    v_k := (args ->> 'k')::integer;
    v_pool := greatest(v_k * 3, 20);
    v_query_text := args ->> 'query_text';
    v_folded_query := app_private.fold_vietnamese(v_query_text);

    for v_tok in
        select distinct tok
        from unnest(tsvector_to_array(to_tsvector('simple'::regconfig, v_query_text))) as tok
        where length(tok) >= 2
        order by tok
        limit 32
    loop
        v_part := plainto_tsquery('simple'::regconfig, v_tok);
        if v_part is not null and v_part::text <> '' then
            v_fts_query := case when v_fts_query is null then v_part else v_fts_query || v_part end;
        end if;
    end loop;
    if v_fts_query is null then
        v_fts_query := plainto_tsquery('simple'::regconfig, v_query_text);
        if v_fts_query::text = '' then
            v_fts_query := null;
        end if;
    end if;

    for v_tok in
        select distinct tok
        from unnest(tsvector_to_array(to_tsvector('simple'::regconfig, v_folded_query))) as tok
        where length(tok) >= 2
        order by tok
        limit 32
    loop
        v_part := plainto_tsquery('simple'::regconfig, v_tok);
        if v_part is not null and v_part::text <> '' then
            v_fts_folded := case when v_fts_folded is null then v_part else v_fts_folded || v_part end;
        end if;
    end loop;
    if v_fts_folded is null then
        v_fts_folded := plainto_tsquery('simple'::regconfig, v_folded_query);
        if v_fts_folded::text = '' then
            v_fts_folded := null;
        end if;
    end if;

    with eligible as (
        select c.chunk_id, c.material_id, c.page, c.learning_ordinal, c.text, c.embedding,
               c.search_vector, c.search_vector_folded
        from app_private.material_chunks c
        join app_private.materials m
          on m.user_id = c.user_id and m.material_id = c.material_id
        where c.user_id = uid
          and c.material_id = any(v_session.material_ids)
          and c.learning_ordinal is not null
          and c.embedding is not null
          and m.learning_status = 'READY'
    ),
    dense as (
        select e.chunk_id,
               row_number() over (
                   order by e.embedding operator(extensions.<=>) v_emb asc, e.material_id, e.learning_ordinal
               ) as r_dense
        from eligible e
        order by e.embedding operator(extensions.<=>) v_emb asc, e.material_id, e.learning_ordinal
        limit v_pool
    ),
    lexical as (
        select e.chunk_id,
               greatest(
                   case when v_fts_query is not null and e.search_vector @@ v_fts_query
                        then ts_rank_cd(e.search_vector, v_fts_query)::double precision
                        else 0.0::double precision end,
                   case when v_fts_folded is not null and e.search_vector_folded @@ v_fts_folded
                        then ts_rank_cd(e.search_vector_folded, v_fts_folded)::double precision * 0.9::double precision
                        else 0.0::double precision end
               ) as fts_rank,
               row_number() over (
                   order by greatest(
                       case when v_fts_query is not null and e.search_vector @@ v_fts_query
                            then ts_rank_cd(e.search_vector, v_fts_query)::double precision
                            else 0.0::double precision end,
                       case when v_fts_folded is not null and e.search_vector_folded @@ v_fts_folded
                            then ts_rank_cd(e.search_vector_folded, v_fts_folded)::double precision * 0.9::double precision
                            else 0.0::double precision end
                   ) desc, e.material_id, e.learning_ordinal
               ) as r_fts
        from eligible e
        where (v_fts_query is not null and e.search_vector @@ v_fts_query)
           or (v_fts_folded is not null and e.search_vector_folded @@ v_fts_folded)
        order by fts_rank desc, e.material_id, e.learning_ordinal
        limit v_pool
    ),
    fused as (
        select coalesce(d.chunk_id, l.chunk_id) as chunk_id,
               coalesce(1.0::double precision / (60.0 + d.r_dense), 0.0::double precision)
               + coalesce(1.0::double precision / (60.0 + l.r_fts), 0.0::double precision) as rrf_score,
               coalesce(l.fts_rank, 0.0::double precision) as fts_rank
        from dense d
        full outer join lexical l on l.chunk_id = d.chunk_id
    ),
    ranked as (
        select e.chunk_id,
               e.material_id,
               e.page,
               (e.learning_ordinal + 1)::bigint as ordinal,
               e.text,
               least(1.0::double precision,
                     greatest(-1.0::double precision, 1.0 - (e.embedding operator(extensions.<=>) v_emb))) as cosine_similarity,
               f.fts_rank,
               f.rrf_score
        from fused f
        join eligible e on e.chunk_id = f.chunk_id
        order by f.rrf_score desc, cosine_similarity desc, e.material_id, e.learning_ordinal
        limit v_k
    )
    select coalesce(
        jsonb_agg(
            jsonb_build_object(
                'chunk_id', r.chunk_id,
                'material_id', r.material_id,
                'page', r.page,
                'ordinal', r.ordinal,
                'text', r.text,
                'cosine_similarity', r.cosine_similarity,
                'fts_rank', r.fts_rank,
                'rrf_score', r.rrf_score
            )
            order by r.rrf_score desc, r.cosine_similarity desc, r.material_id, r.ordinal
        ),
        '[]'::jsonb
    )
    into v_chunks
    from ranked r;

    return app_private.ok_result(p_request, 'READ', jsonb_build_object(
        'session_id', v_session.session_id,
        'chunks', v_chunks
    ));
exception
    when data_exception then
        return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Invalid retrieval query.');
end;
$$;

alter function app_private.fold_vietnamese(text) owner to sf_rpc_owner;
alter function app_api.search_learning_material_chunks(jsonb) owner to sf_rpc_owner;
revoke all on function app_private.fold_vietnamese(text) from public;
grant execute on function app_private.fold_vietnamese(text) to sf_rpc_owner;
grant execute on function app_api.search_learning_material_chunks(jsonb) to authenticated;
