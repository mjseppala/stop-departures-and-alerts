variable "name" {
  type        = string
  description = "Repository name."

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9._/-]{1,254}$", var.name))
    error_message = "ECR repository names are lower case letters, digits and . _ / -."
  }
}

variable "keep_images" {
  type        = number
  description = "How many images the lifecycle policy keeps (newest first); rollback needs a few."
  default     = 30

  validation {
    condition     = var.keep_images >= 5
    error_message = "Keep at least 5 images so a rollback has something to roll back to."
  }
}
