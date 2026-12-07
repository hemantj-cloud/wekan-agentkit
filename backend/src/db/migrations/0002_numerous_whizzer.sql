DROP INDEX "clients_workspace_host_idx";--> statement-breakpoint
CREATE INDEX "clients_workspace_host_idx" ON "clients" USING btree ("workspace_id","host");