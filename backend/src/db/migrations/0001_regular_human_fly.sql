CREATE UNIQUE INDEX "clients_workspace_host_idx" ON "clients" USING btree ("workspace_id","host") WHERE "clients"."host" <> '';--> statement-breakpoint
CREATE INDEX "expenses_workspace_idx" ON "expenses" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "expenses_client_idx" ON "expenses" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "drafts_workspace_idx" ON "onboarding_drafts" USING btree ("workspace_id");