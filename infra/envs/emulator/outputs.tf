# Passed through untouched: under the emulator the names are loopback host:port values, not AWS host names.

output "table_name" {
  description = "DynamoDB table of favourites and notices (demo.sh gives it to the app)."
  value       = module.notices.table_name
}

output "notice_queue_url" {
  description = "Notice queue URL (demo.sh gives it to the app)."
  value       = module.notices.queue_url
}

output "notice_dead_letter_queue_url" {
  description = "Dead-letter queue of the notice queue."
  value       = module.notices.dead_letter_queue_url
}

output "notice_expire_function_name" {
  description = "Expiry function; invoke it to expire ended notices now."
  value       = module.notices.expire_function_name
}

output "alb_dns_name" {
  description = "Internal load balancer DNS name."
  value       = module.web_service.alb_dns_name
}

output "cloudfront_domain_name" {
  description = "CloudFront distribution domain name."
  value       = module.edge.cloudfront_domain_name
}

output "ecs_service_name" {
  description = "ECS service name."
  value       = module.web_service.ecs_service_name
}

output "ecr_repository_url" {
  description = "ECR repository of the app image."
  value       = module.ecr.repository_url
}

output "github_deploy_role_arn" {
  description = "Deploy role for GitHub Actions (no workflow here uses it)."
  value       = module.github_oidc.deploy_role_arn
}
