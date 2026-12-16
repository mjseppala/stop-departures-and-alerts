# What differs under AWS Emulator, each with its reason. Everything else is the real-AWS default.

# Placeholder: the emulator runs no container image, so no image is pushed and no real digest exists.
image_digest = "sha256:0000000000000000000000000000000000000000000000000000000000000000"

# No task can become healthy on the emulator (it runs no image): aws/aws-emulator#651.
ecs_desired_count         = 0
ecs_wait_for_steady_state = false

# The emulator does not simulate edge propagation; waiting would only time out.
cloudfront_wait_for_deployment = false

# ACM certificates stay PENDING_VALIDATION on the emulator (aws/aws-emulator#526): default certificate, no domain.
acm_certificate_arn = null
aliases             = []

# Examples only: no real GitHub owner or repository ids are committed.
github_owner    = "example-owner"
github_owner_id = "1"
github_repo     = "stop-departures-and-alerts"
github_repo_id  = "2"
