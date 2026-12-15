output "cloudfront_domain_name" {
  description = "Domain name of the distribution (a loopback host:port under the emulator)."
  value       = aws_cloudfront_distribution.this.domain_name
}

output "distribution_arn" {
  description = "ARN of the distribution (the deploy role may invalidate only this one)."
  value       = aws_cloudfront_distribution.this.arn
}
