variable "name" {
  type        = string
  description = "Name of the cluster, service, task family, load balancer and their roles."

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,23}$", var.name))
    error_message = "Use 2-24 lower case letters, digits and hyphens (load balancer names are short)."
  }
}

variable "vpc_id" {
  type        = string
  description = "VPC of the load balancer and the tasks."
}

variable "private_subnet_ids" {
  type        = list(string)
  description = "Two private subnets for the internal load balancer and the tasks."

  validation {
    condition     = length(var.private_subnet_ids) >= 2
    error_message = "A load balancer needs subnets in at least two Availability Zones."
  }
}

variable "image_repository_url" {
  type        = string
  description = "ECR repository address of the app image, without tag or digest."
}

variable "image_digest" {
  type        = string
  description = "Digest of the image to run (sha256:<64 hex>). Deploys are by digest, never by tag."

  validation {
    condition     = can(regex("^sha256:[0-9a-f]{64}$", var.image_digest))
    error_message = "image_digest must look like sha256:<64 lower-case hex digits>; tags are not accepted."
  }
}

variable "container_port" {
  type        = number
  description = "Port the Next.js server listens on in the container."
  default     = 3000
}

variable "health_check_path" {
  type        = string
  description = "Cheap route that answers 200 without calling downstreams."
  default     = "/api/health"
}

variable "cpu" {
  type        = number
  description = "Fargate task CPU units."
  default     = 512
}

variable "memory" {
  type        = number
  description = "Fargate task memory in MiB."
  default     = 1024
}

variable "desired_count" {
  type        = number
  description = "Tasks at creation. One task: the ISR cache is per task (docs/architecture.md, Caching)."
  default     = 1

  validation {
    condition     = var.desired_count >= 0 && var.desired_count <= 10
    error_message = "desired_count must be between 0 and 10."
  }
}

variable "wait_for_steady_state" {
  type        = bool
  description = "Whether apply waits until the service is stable."
  default     = true
}

variable "table_name" {
  type        = string
  description = "DynamoDB table of favourites and notices (given to the app as SDA_TABLE_NAME)."
}

variable "table_arn" {
  type        = string
  description = "ARN of that table; the task role is scoped to it and its index."
}

variable "table_index_name" {
  type        = string
  description = "Name of the table's notice index that the app queries."
}

variable "queue_url" {
  type        = string
  description = "URL of the notice queue (given to the app as SDA_NOTICE_QUEUE_URL)."
}

variable "queue_arn" {
  type        = string
  description = "ARN of the notice queue; the task role may only send to it."
}

variable "ecr_repository_arn" {
  type        = string
  description = "ARN of the image repository; the execution role may only pull from it."
}

variable "environment" {
  type        = map(string)
  description = "Further non-secret environment variables of the app container (for example SDA_TIMETABLE_GRAPHQL_URL). Secrets go through Secrets Manager, never here."
  default     = {}

  validation {
    condition     = length([for k in keys(var.environment) : k if can(regex("(?i)secret|password|token|key", k))]) == 0
    error_message = "A name that looks like a secret belongs in Secrets Manager, not in environment."
  }
}

variable "log_retention_days" {
  type        = number
  description = "Retention of the app's log group."
  default     = 30
}
