# Variables of the real-AWS example. Copy terraform.tfvars.example to terraform.tfvars (git ignores it).

variable "name" {
  type        = string
  description = "Name prefix of every resource."
  default     = "sda"
}

variable "tags" {
  type        = map(string)
  description = "Tags on every resource (provider default_tags)."
  default     = { project = "stop-departures-and-alerts" }
}

variable "functions_dir" {
  type        = string
  description = "Folder with the built function bundles (<dir>/notices/index.mjs, <dir>/expire/index.mjs)."
  default     = "../../../.state/functions"
}

variable "build_dir" {
  type        = string
  description = "Folder the function zips are written to (git ignores .state/)."
  default     = "../../../.state/build"
}

variable "availability_zones" {
  type        = list(string)
  description = "Two Availability Zones of us-east-1."
  default     = ["us-east-1a", "us-east-1b"]
}

variable "table_name" {
  type        = string
  description = "Name of the single DynamoDB table."
  default     = "sda-app"
}

variable "known_routes" {
  type        = list(string)
  description = "Route ids a notice may name: tram lines 4 and 9 of the fixture."
  default     = ["HSL:1004", "HSL:1009"]
}

variable "image_digest" {
  type        = string
  description = "Digest of the app image in ECR (sha256:<64 hex>). Deploys are by digest."
}

variable "timetable_graphql_url" {
  type        = string
  description = "URL of the upstream timetable GraphQL endpoint the app reads."
}

variable "ecs_desired_count" {
  type        = number
  description = "Tasks of the web service at creation."
  default     = 1
}

variable "ecs_wait_for_steady_state" {
  type        = bool
  description = "Whether apply waits for the web service to become stable."
  default     = true
}

variable "cloudfront_wait_for_deployment" {
  type        = bool
  description = "Whether apply waits for the distribution to reach the edge."
  default     = true
}

variable "acm_certificate_arn" {
  type        = string
  description = "ACM certificate (us-east-1) for custom domain names; null uses the default CloudFront certificate."
  default     = null
}

variable "aliases" {
  type        = list(string)
  description = "Custom domain names of the distribution."
  default     = []
}

variable "lambda_tracing_mode" {
  type        = string
  description = "X-Ray tracing mode of the notice functions."
  default     = "Active"
}

variable "github_owner" {
  type        = string
  description = "GitHub owner name in the deploy role's subject claim."
}

variable "github_owner_id" {
  type        = string
  description = "GitHub owner numeric id in the deploy role's subject claim."
}

variable "github_repo" {
  type        = string
  description = "GitHub repository name in the deploy role's subject claim."
}

variable "github_repo_id" {
  type        = string
  description = "GitHub repository numeric id in the deploy role's subject claim."
}

variable "aws_account_id" {
  type        = string
  description = "The only AWS account this configuration may touch (provider allowed_account_ids)."

  validation {
    condition     = can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "aws_account_id is the 12-digit account id."
  }
}
