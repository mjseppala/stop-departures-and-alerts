# Plan-level checks of modules/ecr: tags cannot be overwritten, images are scanned, old images expire.

mock_provider "aws" {
  override_during = plan
}

run "repository_is_immutable_and_scanned" {
  command = plan

  module {
    source = "./modules/ecr"
  }

  variables {
    name = "sda-web"
  }

  assert {
    condition     = aws_ecr_repository.this.image_tag_mutability == "IMMUTABLE"
    error_message = "Image tags must be immutable."
  }

  assert {
    condition     = aws_ecr_repository.this.image_scanning_configuration[0].scan_on_push == true
    error_message = "Images must be scanned on push."
  }

  assert {
    condition     = length(jsondecode(aws_ecr_lifecycle_policy.this.policy).rules) == 2
    error_message = "The lifecycle policy must expire untagged and surplus images."
  }
}
