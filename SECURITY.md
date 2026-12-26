# Security Policy

Waregos is a point-of-sale and inventory system that holds a shop's financial data. Vulnerability reports are greatly appreciated.

## Reporting a vulnerability

**Do not report vulnerabilities through public issues, pull requests or discussions.**

Use GitHub's **private vulnerability reporting** instead:

1. Open the **Security** tab of this repository.
2. Select **Report a vulnerability**.
3. Describe the problem, the steps to reproduce it and its impact.

Only the repository owner can see the report. The project is maintained by one person, so a response may take several days.

## Scope

- The code in this repository: the API (`apps/api`), the web (`apps/web`), the database schema (`packages/database`) and the deployment configuration (`deploy/`).
- Relevant examples: a cashier can see cost data, a role check can be bypassed, stock or purchase records can be changed outside the permitted flows, or a secret is exposed.

**Do not test against the shop's production system.** Run the project locally with sample data, as described in the [`README`](README.md#running-locally).
