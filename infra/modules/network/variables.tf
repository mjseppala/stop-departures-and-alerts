variable "name" {
  type        = string
  description = "Name prefix for every resource of this module."
}

variable "cidr_block" {
  type        = string
  description = "IPv4 range of the VPC; subnets are /24 slices of it."
  default     = "10.40.0.0/16"

  validation {
    condition     = can(cidrhost(var.cidr_block, 0)) && tonumber(split("/", var.cidr_block)[1]) <= 16
    error_message = "cidr_block must be a valid IPv4 range of /16 or larger."
  }
}

variable "availability_zones" {
  type        = list(string)
  description = "Exactly two Availability Zones of the Region (a load balancer needs two)."

  validation {
    condition     = length(var.availability_zones) == 2
    error_message = "Give exactly two Availability Zones."
  }
}
