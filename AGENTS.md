# Architecture rules

- Keep Pipeline Guide as one read-only page shared by employee and admin training routes, using a shared entry card; this keeps the training content consistent without changing pipeline behavior.- Lead-pool sources (AdvizorPro, SEC roster) only insert new CRDs into nl_lead_pool_firms and then call nl_territory_sync_pool; they never update existing pool rows, and city queueing stays in that one SQL function. Why: claimed/owned firms and each salesman's city order must not be disturbed by a reload.
