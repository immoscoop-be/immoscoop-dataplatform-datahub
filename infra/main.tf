provider "google" {
  project = var.project_id
  region  = var.region

  default_labels = {
    app         = "datahub"
    environment = var.environment
  }
}

data "google_project" "this" {}

locals {
  # Every service and application of Data Hub that runs on Cloud Run, with an image of its own
  # (docs/architecture/README.md#services).
  services = toset(["identity", "catalogue", "registry", "query", "eda", "semgraph", "mcp", "web"])

  # The services that keep data in Postgres, each in its own schema (TR-PF-08): query keeps its
  # queries and the Query Log (DEC-LN-01, DEC-PF-29), eda the EDAs of the Resources (TR-ED-01).
  database_services = toset(["identity", "catalogue", "registry", "query", "eda"])

  # Cloud Run gives every service a fixed address, so addresses are known before the services
  # exist: every service needs identity's to validate Access Tokens.
  urls         = { for name in local.services : name => "https://datahub-${name}-${data.google_project.this.number}.${var.region}.run.app" }
  identity_url = local.urls["identity"]

  common_env = {
    DATAHUB_ENVIRONMENT    = var.environment
    DATAHUB_TOKEN_ISSUER   = local.identity_url
    DATAHUB_TOKEN_AUDIENCE = var.token_audience
    DATAHUB_JWKS_URL       = "${local.identity_url}/.well-known/jwks.json"
    # The pages of the web app call the services from the browser (CORS).
    DATAHUB_ALLOWED_ORIGINS = local.urls["web"]
  }

  # The image of every service: exactly the code being applied (TR-PF-17).
  images = {
    for name in local.services :
    name => "${var.region}-docker.pkg.dev/${var.images_project_id}/${var.artifact_repository}/${name}:${var.image_tag}"
  }

  database = {
    DATAHUB_DB_INSTANCE = google_sql_database_instance.main.connection_name
    DATAHUB_DB_NAME     = google_sql_database.datahub.name
  }

  # People read the data as the Role Group of the Data Team, read-only, in Cloud SQL Studio, and only
  # the schemas of registry, catalogue and query: identity keeps sessions and personal data (TR-PF-28,
  # DEC-PF-29).
  data_team_group   = "datahub-datateam@${var.workspace_domain}"
  database_readers  = [local.data_team_group]
  readable_services = toset(["registry", "catalogue", "query"])

  # Each service logs in to Postgres as itself (TR-PF-22).
  database_env = {
    for name in local.database_services :
    name => merge(local.database, { DATAHUB_DB_USER = google_sql_user.service[name].name })
  }

  # Signing in through Google, for the web app and MCP clients (TR-PF-06, TR-PF-25).
  sign_in_env = {
    DATAHUB_WORKSPACE_DOMAIN    = join(",", var.workspace_domains)
    DATAHUB_GOOGLE_OAUTH_CLIENT = "${google_secret_manager_secret.secret["datahub-google-oauth-client"].id}/versions/latest"
    DATAHUB_MCP_REDIRECT_URIS   = join(",", var.mcp_redirect_uris)
    # The way back into Admin when no User of Admin can still sign in (EC-PL-03, TR-UM-06).
    DATAHUB_BREAK_GLASS_ADMINS = join(",", var.break_glass_admins)
    # The server of the web app, a client of identity known in advance (TR-PF-27).
    DATAHUB_WEB_REDIRECT_URI = "${local.urls["web"]}/auth/callback"
  }

  # registry and its ingest job: where the Artifacts come from and where they go (TR-AR-01, TR-AR-02). The dbt
  # projects Data Hub follows and their Source Jobs are no setting: a Data Admin sets them on the page Webhooks
  # (DEC-AR-10).
  ingest_job = "datahub-registry-ingest"
  registry_env = merge(local.database_env["registry"], {
    DATAHUB_ARTIFACT_BUCKET    = google_storage_bucket.artifacts.name
    DATAHUB_DBT_CLOUD_URL      = var.dbt_cloud_url
    DATAHUB_DBT_ACCOUNT_ID     = var.dbt_account_id
    DATAHUB_DBT_CLOUD_TOKEN    = "${google_secret_manager_secret.secret["datahub-dbt-cloud-token"].id}/versions/latest"
    DATAHUB_DBT_WEBHOOK_SECRET = "${google_secret_manager_secret.secret["datahub-dbt-webhook-secret"].id}/versions/latest"
    DATAHUB_INGEST_JOB         = "projects/${var.project_id}/locations/${var.region}/jobs/${local.ingest_job}"
    # Where the ingest job hands over the tables under the exposures tagged datahub (TR-AR-08).
    DATAHUB_CATALOGUE_URL = local.urls["catalogue"]
  })

  service_env = {
    # catalogue asks identity who to notify, by a Google ID token for identity's address (DEC-LN-07).
    # query exchanges an Excel key there, the scheduler asks which keys expire, and identity tells catalogue,
    # each by a Google ID token for the address it calls (TR-PF-07, FR-PL-03).
    identity = merge(local.database_env["identity"], local.token_signing_env, local.sign_in_env, {
      DATAHUB_CATALOGUE_SERVICE_ACCOUNT = google_service_account.service["catalogue"].email
      DATAHUB_QUERY_SERVICE_ACCOUNT     = google_service_account.service["query"].email
      DATAHUB_SCHEDULER_SERVICE_ACCOUNT = google_service_account.scheduler.email
      DATAHUB_CATALOGUE_URL             = local.urls["catalogue"]
    })
    # catalogue takes the exposed tables only from registry, by a Google ID token for its own
    # address (TR-SR-01), and asks registry the lineage around a Resource as itself (DEC-AR-06).
    # query tells it about the Lenses and the decisions on them the same way (TR-CV-02). It notifies by
    # e-mail through the SMTP relay of Workspace and in Slack, links to the web app, and the scheduler has
    # it send what is left (DEC-LN-02, DEC-PF-31). After a new Current Version it has query check what
    # reads the Resources that changed, as itself (FR-SR-52). eda says whether the EDA-Setup of a Resource is
    # complete the same way, by a Google ID token for catalogue's address (TR-ED-05).
    catalogue = merge(local.database_env["catalogue"], {
      DATAHUB_CATALOGUE_URL             = local.urls["catalogue"]
      DATAHUB_REGISTRY_SERVICE_ACCOUNT  = google_service_account.service["registry"].email
      DATAHUB_REGISTRY_URL              = local.urls["registry"]
      DATAHUB_QUERY_SERVICE_ACCOUNT     = google_service_account.service["query"].email
      DATAHUB_QUERY_URL                 = local.urls["query"]
      DATAHUB_IDENTITY_SERVICE_ACCOUNT  = google_service_account.service["identity"].email
      DATAHUB_EDA_SERVICE_ACCOUNT       = google_service_account.service["eda"].email
      DATAHUB_SCHEDULER_SERVICE_ACCOUNT = google_service_account.scheduler.email
      DATAHUB_WEB_URL                   = local.urls["web"]
      DATAHUB_SMTP_HOST                 = "smtp-relay.gmail.com"
      DATAHUB_SMTP_PORT                 = "587"
      DATAHUB_MAIL_FROM                 = var.mail_from
      DATAHUB_DATA_TEAM_EMAIL           = local.data_team_group
      DATAHUB_SLACK_BOT_TOKEN           = "${google_secret_manager_secret.secret["datahub-slack-bot-token"].id}/versions/latest"
    })
    # registry answers catalogue only, by a Google ID token for its own address (DEC-AR-06).
    registry = merge(local.registry_env, {
      DATAHUB_REGISTRY_URL              = local.urls["registry"]
      DATAHUB_CATALOGUE_SERVICE_ACCOUNT = google_service_account.service["catalogue"].email
    })
    # query asks catalogue which Resources the User may see, with their token, and runs the jobs in
    # the project and location of Data Hub, where the tables of its dbt projects are (DEC-SR-32). The
    # scheduler starts its daily check of every Lens and query, and catalogue its check of what reads a
    # Resource that changed, each by a Google ID token for its address (DEC-LE-20, FR-SR-52). For a power
    # user it asks registry, with their token, which tables outside Data Hub it knows (FR-SR-56). It hashes the
    # fields a Source CTE asks hashed with the key of this environment, from its secret (DEC-PL-34, TR-SR-59).
    query = merge(local.database_env["query"], {
      DATAHUB_CATALOGUE_SERVICE_ACCOUNT = google_service_account.service["catalogue"].email
      DATAHUB_CATALOGUE_URL             = local.urls["catalogue"]
      DATAHUB_REGISTRY_URL              = local.urls["registry"]
      DATAHUB_BIGQUERY_PROJECT          = var.project_id
      DATAHUB_BIGQUERY_LOCATION         = var.region
      DATAHUB_QUERY_URL                 = local.urls["query"]
      DATAHUB_SCHEDULER_SERVICE_ACCOUNT = google_service_account.scheduler.email
      DATAHUB_CLEARANCE_HASH_KEY        = "${google_secret_manager_secret.secret["datahub-clearance-hash-key"].id}/versions/latest"
    })
    # eda keeps the EDAs and reads no data itself (DEC-ED-26, TR-ED-08): it asks catalogue about a Resource with the
    # token of the User, has query run its EDA-Probes as that User, and tells catalogue as itself, by a Google ID
    # token for catalogue's address, once the EDA-Setup of a Resource is complete (TR-ED-05). identity is the
    # issuer, as for every service.
    eda = merge(local.database_env["eda"], {
      DATAHUB_QUERY_URL     = local.urls["query"]
      DATAHUB_CATALOGUE_URL = local.urls["catalogue"]
    })
    # The Chart Server is open to everyone, its MCP server too (DEC-PF-24).
    semgraph = { MCP_AUTH = "none" }
    # The MCP endpoint Claude connects to (TR-PF-06). Its tools ask catalogue, query and eda with the token
    # of the User, and link to the pages of the web app (FR-CL-02, FR-CL-06, TR-ED-10).
    mcp = {
      DATAHUB_MCP_RESOURCE  = "${local.urls["mcp"]}/mcp"
      DATAHUB_CATALOGUE_URL = local.urls["catalogue"]
      DATAHUB_QUERY_URL     = local.urls["query"]
      DATAHUB_EDA_URL       = local.urls["eda"]
      DATAHUB_WEB_URL       = local.urls["web"]
    }
    # The web app signs Users in at its own address (DEC-PF-19); its page shows the Collections of
    # catalogue, searches registry, runs queries through query, shows the charts of semgraph and the
    # EDAs of eda (TR-ED-07).
    web = {
      DATAHUB_WEB_URL       = local.urls["web"]
      DATAHUB_CATALOGUE_URL = local.urls["catalogue"]
      DATAHUB_REGISTRY_URL  = local.urls["registry"]
      DATAHUB_QUERY_URL     = local.urls["query"]
      DATAHUB_SEMGRAPH_URL  = local.urls["semgraph"]
      DATAHUB_EDA_URL       = local.urls["eda"]
    }
  }
}
