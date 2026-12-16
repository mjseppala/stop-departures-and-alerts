# The whole stack for a real AWS account: the same wiring as infra/envs/emulator/main.tf. Never applied here.

# Bundles written by `npm run functions:build -- <dir>` (scripts/build-functions.mjs).
data "archive_file" "ingest" {
  type        = "zip"
  source_dir  = "${var.functions_dir}/notices"
  output_path = "${var.build_dir}/notices.zip"
}

data "archive_file" "expire" {
  type        = "zip"
  source_dir  = "${var.functions_dir}/expire"
  output_path = "${var.build_dir}/expire.zip"
}

module "network" {
  source             = "../../modules/network"
  name               = var.name
  availability_zones = var.availability_zones
}

module "ecr" {
  source = "../../modules/ecr"
  name   = "${var.name}-web"
}

module "notices" {
  source       = "../../modules/notices"
  name         = "${var.name}-notices"
  table_name   = var.table_name
  known_routes = var.known_routes
  tracing_mode = var.lambda_tracing_mode
  ingest_package = {
    file   = data.archive_file.ingest.output_path
    sha256 = data.archive_file.ingest.output_base64sha256
  }
  expire_package = {
    file   = data.archive_file.expire.output_path
    sha256 = data.archive_file.expire.output_base64sha256
  }
}

module "web_service" {
  source                = "../../modules/web_service"
  name                  = "${var.name}-web"
  vpc_id                = module.network.vpc_id
  private_subnet_ids    = module.network.private_subnet_ids
  image_repository_url  = module.ecr.repository_url
  image_digest          = var.image_digest
  ecr_repository_arn    = module.ecr.repository_arn
  desired_count         = var.ecs_desired_count
  wait_for_steady_state = var.ecs_wait_for_steady_state
  table_name            = module.notices.table_name
  table_arn             = module.notices.table_arn
  table_index_name      = module.notices.table_index_name
  queue_url             = module.notices.queue_url
  queue_arn             = module.notices.queue_arn
  environment           = { SDA_TIMETABLE_GRAPHQL_URL = var.timetable_graphql_url }
}

module "edge" {
  source              = "../../modules/edge"
  name                = var.name
  alb_arn             = module.web_service.alb_arn
  alb_dns_name        = module.web_service.alb_dns_name
  acm_certificate_arn = var.acm_certificate_arn
  aliases             = var.aliases
  wait_for_deployment = var.cloudfront_wait_for_deployment
}

module "github_oidc" {
  source                      = "../../modules/github_oidc"
  name                        = var.name
  github_owner                = var.github_owner
  github_owner_id             = var.github_owner_id
  github_repo                 = var.github_repo
  github_repo_id              = var.github_repo_id
  ecr_repository_arn          = module.ecr.repository_arn
  ecs_service_arn             = module.web_service.ecs_service_arn
  task_definition_arn         = module.web_service.task_definition_arn
  pass_role_arns              = module.web_service.task_role_arns
  cloudfront_distribution_arn = module.edge.distribution_arn
}
