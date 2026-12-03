# Intelligent Academic Planner

Planner is one of StudyFlow AI's three implemented features. It owns task confirmation, busy intervals (within an implicit 06:00–22:00 Vietnam-time planning day), source ingestion, deterministic scheduling, plan proposals and explicit approval.

## Sources

- [Domain schema](schema.md)
- [Scheduling rules](scheduling.md)
- [Source ingestion](ingestion.md)
- [Usability protocol](evaluation/usability-protocol.md)
- [Machine-readable integration contract](../../../contracts/README.md)
- [Supabase migrations](../../../supabase/migrations/)
- [Backend implementation](../../../backend/app/f1/)

The `f1` code and schema names are retained as compatibility paths. New product documentation should call this feature “Planner” rather than using F1 as the project scope.
