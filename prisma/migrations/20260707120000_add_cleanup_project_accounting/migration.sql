CREATE TABLE "cleanup_companies" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "is_supplier" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "phone" TEXT,
  "email" TEXT,
  "comment" TEXT,
  "created_by" UUID NOT NULL,
  "updated_by" UUID,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "cleanup_companies_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cleanup_people" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "company_id" UUID,
  "name" TEXT NOT NULL,
  "role" TEXT,
  "phone" TEXT,
  "email" TEXT,
  "standard_hourly_rate" NUMERIC(12, 2),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "comment" TEXT,
  "created_by" UUID NOT NULL,
  "updated_by" UUID,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "cleanup_people_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cleanup_categories" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "scope" TEXT NOT NULL DEFAULT 'shared',
  "name" TEXT NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "is_hidden" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_by" UUID NOT NULL,
  "updated_by" UUID,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "cleanup_categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "cleanup_audit_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "cleanup_project_id" UUID,
  "user_id" UUID NOT NULL,
  "action" TEXT NOT NULL,
  "entity_type" TEXT NOT NULL,
  "entity_id" TEXT,
  "details" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "cleanup_audit_logs_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "cleanup_project_costs"
  DROP CONSTRAINT IF EXISTS "cleanup_project_costs_type_check";

ALTER TABLE "cleanup_project_costs"
  ADD COLUMN "entry_kind" TEXT NOT NULL DEFAULT 'cost',
  ADD COLUMN "status" TEXT,
  ADD COLUMN "quantity" NUMERIC(12, 2),
  ADD COLUMN "unit_label" TEXT,
  ADD COLUMN "start_time" TIMESTAMPTZ,
  ADD COLUMN "end_time" TIMESTAMPTZ,
  ADD COLUMN "break_minutes" INTEGER,
  ADD COLUMN "hours_worked" NUMERIC(12, 2),
  ADD COLUMN "hourly_rate" NUMERIC(12, 2),
  ADD COLUMN "person_id" UUID,
  ADD COLUMN "company_id" UUID,
  ADD COLUMN "category_id" UUID,
  ADD COLUMN "documentation_entry_id" UUID,
  ADD COLUMN "metadata" JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE "cleanup_people"
  ADD CONSTRAINT "cleanup_people_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "cleanup_companies"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "cleanup_audit_logs"
  ADD CONSTRAINT "cleanup_audit_logs_cleanup_project_id_fkey"
  FOREIGN KEY ("cleanup_project_id") REFERENCES "cleanup_projects"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "cleanup_project_costs"
  ADD CONSTRAINT "cleanup_project_costs_person_id_fkey"
  FOREIGN KEY ("person_id") REFERENCES "cleanup_people"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "cleanup_project_costs"
  ADD CONSTRAINT "cleanup_project_costs_company_id_fkey"
  FOREIGN KEY ("company_id") REFERENCES "cleanup_companies"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "cleanup_project_costs"
  ADD CONSTRAINT "cleanup_project_costs_category_id_fkey"
  FOREIGN KEY ("category_id") REFERENCES "cleanup_categories"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "cleanup_project_costs"
  ADD CONSTRAINT "cleanup_project_costs_documentation_entry_id_fkey"
  FOREIGN KEY ("documentation_entry_id") REFERENCES "cleanup_evidence_entries"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "cleanup_companies_tenant_id_name_idx"
  ON "cleanup_companies"("tenant_id", "name");

CREATE INDEX "cleanup_companies_tenant_id_is_supplier_idx"
  ON "cleanup_companies"("tenant_id", "is_supplier");

CREATE INDEX "cleanup_people_tenant_id_name_idx"
  ON "cleanup_people"("tenant_id", "name");

CREATE INDEX "cleanup_people_company_id_idx"
  ON "cleanup_people"("company_id");

CREATE UNIQUE INDEX "cleanup_categories_tenant_id_scope_name_key"
  ON "cleanup_categories"("tenant_id", "scope", "name");

CREATE INDEX "cleanup_categories_tenant_id_scope_sort_order_idx"
  ON "cleanup_categories"("tenant_id", "scope", "sort_order");

CREATE INDEX "cleanup_audit_logs_tenant_id_created_at_idx"
  ON "cleanup_audit_logs"("tenant_id", "created_at" DESC);

CREATE INDEX "cleanup_audit_logs_cleanup_project_id_created_at_idx"
  ON "cleanup_audit_logs"("cleanup_project_id", "created_at" DESC);

CREATE INDEX "cleanup_project_costs_cleanup_project_id_entry_kind_idx"
  ON "cleanup_project_costs"("cleanup_project_id", "entry_kind");

CREATE INDEX "cleanup_project_costs_person_id_idx"
  ON "cleanup_project_costs"("person_id");

CREATE INDEX "cleanup_project_costs_company_id_idx"
  ON "cleanup_project_costs"("company_id");

CREATE INDEX "cleanup_project_costs_category_id_idx"
  ON "cleanup_project_costs"("category_id");

ALTER TABLE "cleanup_companies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cleanup_people" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cleanup_categories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "cleanup_audit_logs" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cleanup_companies_select_own_tenant"
  ON "cleanup_companies"
  FOR SELECT
  TO authenticated
  USING (auth.uid() = "tenant_id");

CREATE POLICY "cleanup_companies_insert_own_tenant"
  ON "cleanup_companies"
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = "tenant_id" AND auth.uid() = "created_by");

CREATE POLICY "cleanup_companies_update_own_tenant"
  ON "cleanup_companies"
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = "tenant_id")
  WITH CHECK (auth.uid() = "tenant_id");

CREATE POLICY "cleanup_companies_delete_own_tenant"
  ON "cleanup_companies"
  FOR DELETE
  TO authenticated
  USING (auth.uid() = "tenant_id");

CREATE POLICY "cleanup_people_select_own_tenant"
  ON "cleanup_people"
  FOR SELECT
  TO authenticated
  USING (auth.uid() = "tenant_id");

CREATE POLICY "cleanup_people_insert_own_tenant"
  ON "cleanup_people"
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = "tenant_id" AND auth.uid() = "created_by");

CREATE POLICY "cleanup_people_update_own_tenant"
  ON "cleanup_people"
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = "tenant_id")
  WITH CHECK (auth.uid() = "tenant_id");

CREATE POLICY "cleanup_people_delete_own_tenant"
  ON "cleanup_people"
  FOR DELETE
  TO authenticated
  USING (auth.uid() = "tenant_id");

CREATE POLICY "cleanup_categories_select_own_tenant"
  ON "cleanup_categories"
  FOR SELECT
  TO authenticated
  USING (auth.uid() = "tenant_id");

CREATE POLICY "cleanup_categories_insert_own_tenant"
  ON "cleanup_categories"
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = "tenant_id" AND auth.uid() = "created_by");

CREATE POLICY "cleanup_categories_update_own_tenant"
  ON "cleanup_categories"
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = "tenant_id")
  WITH CHECK (auth.uid() = "tenant_id");

CREATE POLICY "cleanup_categories_delete_own_tenant"
  ON "cleanup_categories"
  FOR DELETE
  TO authenticated
  USING (auth.uid() = "tenant_id");

CREATE POLICY "cleanup_audit_logs_select_own_tenant"
  ON "cleanup_audit_logs"
  FOR SELECT
  TO authenticated
  USING (auth.uid() = "tenant_id");

CREATE POLICY "cleanup_audit_logs_insert_own_tenant"
  ON "cleanup_audit_logs"
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = "tenant_id" AND auth.uid() = "user_id");
