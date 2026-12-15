# infra/ itself is the root that `terraform test` runs from: infra/tests/*.tftest.hcl test each module in
# infra/modules with a mocked AWS provider (a test directory must sit inside the root it tests). It declares
# no resources; the deployable roots are infra/envs/emulator and infra/envs/aws-example.
terraform {
  required_version = "1.17.3"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "6.75.0"
    }
  }
}
