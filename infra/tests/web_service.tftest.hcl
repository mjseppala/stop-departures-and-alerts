# Plan-level checks of modules/web_service with a mocked AWS provider (no credentials, no API calls).
# TM-I-06: the load balancer is internal and reachable only from CloudFront; the tasks only from the load balancer.
# TM-E-03: the task role is limited to one table, one queue and its log group; no wildcard action or resource.

# Computed ids and ARNs get fixed values already at plan time, so the assertions can compare them.
mock_provider "aws" {
  override_during = plan

  mock_resource "aws_security_group" {
    defaults = { id = "sg-0task0000000000000" }
  }
  mock_resource "aws_secretsmanager_secret" {
    defaults = { arn = "arn:aws:secretsmanager:us-east-1:123456789012:secret:sda-web-AbCdEf" }
  }
  mock_resource "aws_cloudwatch_log_group" {
    defaults = { arn = "arn:aws:logs:us-east-1:123456789012:log-group:/ecs/sda-web" }
  }
  mock_data "aws_ec2_managed_prefix_list" {
    defaults = { id = "pl-3b927c52" }
  }
}

override_resource {
  target          = aws_security_group.alb
  override_during = plan
  values          = { id = "sg-0alb00000000000000" }
}

variables {
  name                 = "sda-web"
  vpc_id               = "vpc-0123456789abcdef0"
  private_subnet_ids   = ["subnet-0aaaaaaaaaaaaaaaa", "subnet-0bbbbbbbbbbbbbbbb"]
  image_repository_url = "123456789012.dkr.ecr.us-east-1.amazonaws.com/sda-web"
  image_digest         = "sha256:1111111111111111111111111111111111111111111111111111111111111111"
  ecr_repository_arn   = "arn:aws:ecr:us-east-1:123456789012:repository/sda-web"
  table_name           = "sda-app"
  table_arn            = "arn:aws:dynamodb:us-east-1:123456789012:table/sda-app"
  table_index_name     = "gsi1"
  queue_url            = "https://sqs.us-east-1.amazonaws.com/123456789012/sda-notices"
  queue_arn            = "arn:aws:sqs:us-east-1:123456789012:sda-notices"
  environment          = { SDA_TIMETABLE_GRAPHQL_URL = "https://timetable.example.invalid/graphql" }
}

run "tm_i_06_load_balancer_is_internal_and_fronted_by_cloudfront_only" {
  command = plan

  module {
    source = "./modules/web_service"
  }

  assert {
    condition     = aws_lb.this.internal == true
    error_message = "The load balancer must be internal (reached through a CloudFront VPC origin)."
  }

  assert {
    condition     = aws_lb.this.drop_invalid_header_fields == true
    error_message = "The load balancer must drop invalid header fields."
  }

  assert {
    condition     = aws_vpc_security_group_ingress_rule.alb_from_cloudfront.prefix_list_id == data.aws_ec2_managed_prefix_list.cloudfront.id && aws_vpc_security_group_ingress_rule.alb_from_cloudfront.cidr_ipv4 == null && aws_vpc_security_group_ingress_rule.alb_from_cloudfront.cidr_ipv6 == null
    error_message = "The load balancer's only ingress must come from the CloudFront origin-facing prefix list, never a CIDR."
  }

  assert {
    condition     = data.aws_ec2_managed_prefix_list.cloudfront.name == "com.amazonaws.global.cloudfront.origin-facing"
    error_message = "The prefix list must be CloudFront's origin-facing list."
  }

  assert {
    condition     = aws_vpc_security_group_ingress_rule.task_from_alb.referenced_security_group_id == aws_security_group.alb.id && aws_vpc_security_group_ingress_rule.task_from_alb.cidr_ipv4 == null
    error_message = "Tasks must accept traffic only from the load balancer's security group."
  }

  assert {
    condition     = aws_ecs_service.web.network_configuration[0].assign_public_ip == false
    error_message = "Tasks must not get public IP addresses."
  }
}

run "task_definition_is_hardened_and_pinned_by_digest" {
  command = plan

  module {
    source = "./modules/web_service"
  }

  assert {
    condition     = jsondecode(aws_ecs_task_definition.web.container_definitions)[0].readonlyRootFilesystem == true
    error_message = "The container's root file system must be read-only."
  }

  assert {
    condition     = jsondecode(aws_ecs_task_definition.web.container_definitions)[0].user == "1000:1000"
    error_message = "The container must run as the numeric non-root user 1000:1000."
  }

  assert {
    condition     = endswith(jsondecode(aws_ecs_task_definition.web.container_definitions)[0].image, "@sha256:1111111111111111111111111111111111111111111111111111111111111111")
    error_message = "The image must be referenced by digest."
  }

  assert {
    condition     = toset([for s in jsondecode(aws_ecs_task_definition.web.container_definitions)[0].secrets : s.name]) == toset(["SDA_SESSION_SECRET", "SDA_REVALIDATE_SECRET"])
    error_message = "Both secrets must come from Secrets Manager through `secrets`."
  }

  assert {
    condition     = length([for e in jsondecode(aws_ecs_task_definition.web.container_definitions)[0].environment : e if strcontains(e.name, "SECRET")]) == 0
    error_message = "No secret may be passed as a plain environment variable."
  }

  assert {
    condition     = jsondecode(aws_ecs_task_definition.web.container_definitions)[0].logConfiguration.options.mode == "non-blocking"
    error_message = "awslogs must be non-blocking with a buffer."
  }

  assert {
    condition     = aws_ecs_service.web.deployment_circuit_breaker[0].enable && aws_ecs_service.web.deployment_circuit_breaker[0].rollback
    error_message = "Rolling deployments must have the circuit breaker with rollback."
  }

  assert {
    condition     = aws_ecs_task_definition.web.runtime_platform[0].cpu_architecture == "X86_64"
    error_message = "The task runs on X86_64, the architecture the image is built for."
  }
}

run "an_image_tag_is_refused" {
  command = plan

  module {
    source = "./modules/web_service"
  }

  variables {
    image_digest = "latest"
  }

  expect_failures = [var.image_digest]
}

run "tm_e_03_roles_have_no_wildcards_and_one_table_one_queue" {
  command = plan

  module {
    source = "./modules/web_service"
  }

  assert {
    condition = alltrue([for s in concat(jsondecode(aws_iam_role_policy.task.policy).Statement, jsondecode(aws_iam_role_policy.execution.policy).Statement) :
    alltrue([for a in flatten([s.Action]) : !strcontains(a, "*")])])
    error_message = "No IAM action may contain a wildcard."
  }

  assert {
    condition     = alltrue([for s in jsondecode(aws_iam_role_policy.task.policy).Statement : !contains(flatten([s.Resource]), "*")])
    error_message = "The task role must name its resources."
  }

  assert {
    # The only "*" resource allowed: ecr:GetAuthorizationToken, which has no resource-level permissions.
    condition = alltrue([for s in jsondecode(aws_iam_role_policy.execution.policy).Statement :
    !contains(flatten([s.Resource]), "*") || flatten([s.Action]) == ["ecr:GetAuthorizationToken"]])
    error_message = "The execution role may use Resource \"*\" only for ecr:GetAuthorizationToken."
  }

  assert {
    condition = toset(flatten([for s in jsondecode(aws_iam_role_policy.task.policy).Statement : s.Resource if anytrue([for a in s.Action : startswith(a, "dynamodb:")])])) == toset([
      "arn:aws:dynamodb:us-east-1:123456789012:table/sda-app",
      "arn:aws:dynamodb:us-east-1:123456789012:table/sda-app/index/gsi1",
    ])
    error_message = "The task role may touch only the one table and its index."
  }

  assert {
    condition     = flatten([for s in jsondecode(aws_iam_role_policy.task.policy).Statement : s.Resource if contains(s.Action, "sqs:SendMessage")]) == ["arn:aws:sqs:us-east-1:123456789012:sda-notices"]
    error_message = "The task role may send only to the one queue."
  }

  assert {
    condition     = aws_iam_role.task.name != aws_iam_role.execution.name
    error_message = "Execution role and task role must be separate."
  }
}
