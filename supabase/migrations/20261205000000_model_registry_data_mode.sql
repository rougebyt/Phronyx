alter table public.model_registry
  drop constraint if exists model_registry_model_name_model_version_key;

alter table public.model_registry
  add constraint model_registry_name_version_mode_key
  unique (model_name, model_version, data_mode);

notify pgrst, 'reload schema';