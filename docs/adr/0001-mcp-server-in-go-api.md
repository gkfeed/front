# Host the GKFEED MCP server in the Go API

The Go API owns account access and feed operations, so it hosts the remote MCP endpoint and enforces per-key permissions. This lets external agents use the same subscription rules as the web app without deploying a separate service or making an extra network call for each operation. The frontend manages keys through the API, and the infrastructure repository owns the database schema.
