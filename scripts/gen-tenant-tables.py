# Regenerates src/lib/tenantTables.generated.ts: every public table with a client_id column.
import re
s = open('src/integrations/supabase/types.ts').read()
pub = s[s.index('public: {'):]
block = pub[pub.index('Tables: {'):pub.index('Views: {')]
names = [m.group(1) for m in re.finditer(r'\n      (\w+): \{\n        Row: \{(.*?)\n        \}', block, re.S) if 'client_id' in re.findall(r'\n          (\w+):', m.group(2))]
open('src/lib/tenantTables.generated.ts', 'w').write("// Generated from src/integrations/supabase/types.ts: every public table with a client_id column.\n// Regenerate with scripts/gen-tenant-tables.py after schema changes.\nexport const TENANT_TABLES: ReadonlySet<string> = new Set([\n" + "".join(f'  "{n}",\n' for n in names) + "]);\n")
