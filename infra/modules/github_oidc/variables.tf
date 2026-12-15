variable "name" {
  type        = string
  description = "Name prefix of the deploy role."
}

variable "github_owner" {
  type        = string
  description = "GitHub owner (user or organisation) name."

  validation {
    condition     = can(regex("^[A-Za-z0-9-]{1,39}$", var.github_owner))
    error_message = "github_owner must be a GitHub user or organisation name."
  }
}

variable "github_owner_id" {
  type        = string
  description = "Numeric id of the owner (immutable subject claim)."

  validation {
    condition     = can(regex("^[0-9]+$", var.github_owner_id))
    error_message = "github_owner_id is the numeric id, not the name."
  }
}

variable "github_repo" {
  type        = string
  description = "Repository name without the owner."

  validation {
    condition     = can(regex("^[A-Za-z0-9_.-]{1,100}$", var.github_repo))
    error_message = "github_repo must be a repository name without the owner."
  }
}

variable "github_repo_id" {
  type        = string
  description = "Numeric id of the repository (immutable subject claim)."

  validation {
    condition     = can(regex("^[0-9]+$", var.github_repo_id))
    error_message = "github_repo_id is the numeric id, not the name."
  }
}

variable "github_environment" {
  type        = string
  description = "GitHub deployment environment whose jobs may assume the role."
  default     = "production"

  validation {
    condition     = can(regex("^[A-Za-z0-9_-]{1,255}$", var.github_environment))
    error_message = "github_environment must be a plain environment name (no wildcards)."
  }
}

variable "ecr_repository_arn" {
  type        = string
  description = "The one repository the role may push to."
}

variable "ecs_service_arn" {
  type        = string
  description = "The one service the role may update."
}

variable "task_definition_arn" {
  type        = string
  description = "A revision of the one task family the role may register new revisions of."
}

variable "pass_role_arns" {
  type        = list(string)
  description = "The execution and task roles the role may pass to ECS."
}

variable "cloudfront_distribution_arn" {
  type        = string
  description = "The one distribution the role may invalidate."
}
