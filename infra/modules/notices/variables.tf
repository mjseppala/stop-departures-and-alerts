variable "name" {
  type        = string
  description = "Name of the queue and the ingest function; the expiry function and the dead-letter queue get suffixes."
}

variable "table_name" {
  type        = string
  description = "Name of the single DynamoDB table (favourites and notices)."
  default     = "sda-app"
}

variable "known_routes" {
  type        = list(string)
  description = "Route ids a notice may name (the function rejects any other), for example HSL:1004."

  validation {
    condition     = length(var.known_routes) > 0 && alltrue([for r in var.known_routes : can(regex("^[A-Za-z0-9]+:[A-Za-z0-9_.-]+$", r))])
    error_message = "Give at least one feed-scoped route id such as HSL:1004 (no commas)."
  }
}

variable "ingest_package" {
  type = object({
    file   = string
    sha256 = string
  })
  description = "Zip of the queue consumer (index.mjs exporting handler) and its base64 SHA-256."
}

variable "expire_package" {
  type = object({
    file   = string
    sha256 = string
  })
  description = "Zip of the expiry handler and its base64 SHA-256."
}

variable "function_timeout_seconds" {
  type        = number
  description = "Timeout of both functions; the queue's visibility timeout is six times this."
  default     = 10

  validation {
    condition     = var.function_timeout_seconds >= 3 && var.function_timeout_seconds <= 120
    error_message = "Keep the timeout between 3 and 120 seconds."
  }
}

variable "tracing_mode" {
  type        = string
  description = "X-Ray tracing mode of both functions."
  default     = "Active"

  validation {
    condition     = contains(["Active", "PassThrough"], var.tracing_mode)
    error_message = "tracing_mode must be Active or PassThrough."
  }
}

variable "expiry_schedule" {
  type        = string
  description = "EventBridge schedule expression of the expiry function."
  default     = "rate(5 minutes)"
}

variable "log_retention_days" {
  type        = number
  description = "Retention of the functions' log groups."
  default     = 30
}

variable "alarm_actions" {
  type        = list(string)
  description = "ARNs (for example an SNS topic) told when dead letters appear; empty keeps the alarm silent but visible."
  default     = []
}
