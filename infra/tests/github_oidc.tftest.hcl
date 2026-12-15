# Plan-level checks of modules/github_oidc: the trust policy pins audience and the immutable subject form,
# and the deploy role reaches only the one repository, service, task family, two roles and distribution.

# Computed ids and ARNs get fixed values already at plan time, so the assertions can compare them.
mock_provider "aws" {
  override_during = plan

  mock_resource "aws_iam_openid_connect_provider" {
    defaults = { arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com" }
  }
}

variables {
  name                        = "sda"
  github_owner                = "example-owner"
  github_owner_id             = "1"
  github_repo                 = "stop-departures-and-alerts"
  github_repo_id              = "2"
  ecr_repository_arn          = "arn:aws:ecr:us-east-1:123456789012:repository/sda-web"
  ecs_service_arn             = "arn:aws:ecs:us-east-1:123456789012:service/sda-web/sda-web"
  task_definition_arn         = "arn:aws:ecs:us-east-1:123456789012:task-definition/sda-web:7"
  pass_role_arns              = ["arn:aws:iam::123456789012:role/sda-web-execution", "arn:aws:iam::123456789012:role/sda-web-task"]
  cloudfront_distribution_arn = "arn:aws:cloudfront::123456789012:distribution/E2EXAMPLE"
}

run "trust_policy_uses_the_immutable_subject" {
  command = plan

  module {
    source = "./modules/github_oidc"
  }

  assert {
    condition     = jsondecode(aws_iam_role.deploy.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"] == "repo:example-owner@1/stop-departures-and-alerts@2:environment:production"
    error_message = "The subject must be the immutable form repo:<owner>@<id>/<repo>@<id>:environment:<env>, matched exactly."
  }

  assert {
    condition     = jsondecode(aws_iam_role.deploy.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:aud"] == "sts.amazonaws.com"
    error_message = "The audience must be sts.amazonaws.com."
  }

  assert {
    condition     = keys(jsondecode(aws_iam_role.deploy.assume_role_policy).Statement[0].Condition) == ["StringEquals"]
    error_message = "Only StringEquals: no StringLike wildcards in the trust policy."
  }
}

run "deploy_permissions_are_scoped" {
  command = plan

  module {
    source = "./modules/github_oidc"
  }

  assert {
    condition     = alltrue([for s in jsondecode(aws_iam_role_policy.deploy.policy).Statement : alltrue([for a in s.Action : !strcontains(a, "*")])])
    error_message = "No IAM action may contain a wildcard."
  }

  assert {
    condition = alltrue([for s in jsondecode(aws_iam_role_policy.deploy.policy).Statement :
    !contains(s.Resource, "*") || s.Action == ["ecr:GetAuthorizationToken"]])
    error_message = "Resource \"*\" is allowed only for ecr:GetAuthorizationToken."
  }

  assert {
    condition     = one([for s in jsondecode(aws_iam_role_policy.deploy.policy).Statement : s.Resource if contains(s.Action, "ecs:RegisterTaskDefinition")]) == ["arn:aws:ecs:us-east-1:123456789012:task-definition/sda-web:*"]
    error_message = "New task definition revisions are allowed for the one family only."
  }

  assert {
    condition     = one([for s in jsondecode(aws_iam_role_policy.deploy.policy).Statement : s.Condition if contains(s.Action, "iam:PassRole")])["StringEquals"]["iam:PassedToService"] == "ecs-tasks.amazonaws.com"
    error_message = "The two roles may be passed to ECS tasks only."
  }
}

run "a_name_instead_of_an_id_is_refused" {
  command = plan

  module {
    source = "./modules/github_oidc"
  }

  variables {
    github_repo_id = "stop-departures-and-alerts"
  }

  expect_failures = [var.github_repo_id]
}
