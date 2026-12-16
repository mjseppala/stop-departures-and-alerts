output "vpc_id" {
  description = "Id of the VPC."
  value       = aws_vpc.this.id
}

output "private_subnet_ids" {
  description = "Ids of the two private subnets (load balancer and tasks)."
  value       = aws_subnet.private[*].id
}
