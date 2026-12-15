variable "name" {
  type        = string
  description = "Name prefix of the distribution's policies, VPC origin and web ACL."
}

variable "alb_arn" {
  type        = string
  description = "ARN of the internal load balancer the VPC origin points at."
}

variable "alb_dns_name" {
  type        = string
  description = "DNS name of that load balancer (the origin's domain name)."
}

variable "rate_limit_per_5_minutes" {
  type        = number
  description = "Requests one client address may make in five minutes before the web ACL blocks it."
  default     = 1000

  validation {
    condition     = var.rate_limit_per_5_minutes >= 10 && var.rate_limit_per_5_minutes <= 2000000000
    error_message = "AWS WAF accepts rate limits from 10 to 2,000,000,000."
  }
}

variable "price_class" {
  type        = string
  description = "CloudFront price class."
  default     = "PriceClass_100"

  validation {
    condition     = contains(["PriceClass_100", "PriceClass_200", "PriceClass_All"], var.price_class)
    error_message = "price_class must be PriceClass_100, PriceClass_200 or PriceClass_All."
  }
}

variable "acm_certificate_arn" {
  type        = string
  description = "ACM certificate in us-east-1 for the aliases; null uses the default *.cloudfront.net certificate."
  default     = null

  validation {
    condition     = var.acm_certificate_arn == null || can(regex("^arn:aws[a-z-]*:acm:us-east-1:[0-9]{12}:certificate/", var.acm_certificate_arn))
    error_message = "A CloudFront certificate must be an ACM certificate ARN in us-east-1."
  }
}

variable "aliases" {
  type        = list(string)
  description = "Custom domain names of the distribution; needs acm_certificate_arn."
  default     = []
}

variable "wait_for_deployment" {
  type        = bool
  description = "Whether apply waits until the distribution is deployed to the edge."
  default     = true
}
