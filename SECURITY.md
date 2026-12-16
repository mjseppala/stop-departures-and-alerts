# Security policy

## Reporting a problem

Please report a security problem privately through GitHub's private vulnerability reporting: on this repository, open the **Security** tab and choose **Report a vulnerability**. Do not open a public issue for it.

Say what you found, how to reproduce it against a local run (`./demo.sh up`), and what you think the effect is. You will get an answer in the advisory thread.

## Scope

In scope: the code in this repository: the Next.js app, its REST and tRPC APIs and Server Actions, the notice function, the upstream timetable stand-in, the Terraform in `infra/` and the workflows in `.github/workflows/`.

Out of scope: AWS, AWS Emulator, GitHub, the timetable data's publisher and any other third party's systems. Please test only against your own local run; never against a host you do not control.

## What this is

A demonstration project. It has no users and no hosted deployment: everything runs locally under Docker Compose with AWS Emulator, with demo accounts whose passwords are generated for each run. The threat model, its accepted risks and the mitigation for each OWASP Top 10:2025 category are in [`docs/security/`](docs/security/).
