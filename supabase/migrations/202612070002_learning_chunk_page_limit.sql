-- Raise Daily AI Learning chunk page ceiling from 50 to 100 to match materials_learning_limits and Assessment.
alter table app_private.material_chunks
    drop constraint if exists material_chunks_learning_embedding_check,
    add constraint material_chunks_learning_embedding_check check (
        (learning_ordinal is null and embedding is null and embedding_model is null)
        or (learning_ordinal is not null and embedding is not null
            and embedding_model is not distinct from 'intfloat/multilingual-e5-small'
            and abs(extensions.vector_norm(embedding) - 1) <= 0.0001
            and page <= 100 and length(text) <= 1600)
    );
