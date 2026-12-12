# Backend release checks

## Automation and email

- Configure separate high-entropy values for `HTD_COMPONENT_MONITOR_SECRET` and `HTD_DELIVERY_WORKER_SECRET` in the approved Vercel environment and matching GitHub Actions secrets. Apply the values with the component and delivery roles separated. Set `HTD_OPERATIONS_ORIGIN` to the approved HTTPS origin. Validate the manual default-branch workflow before activating scheduling. The workflow is dormant with the origin unset. GitHub runs scheduled workflows from the default branch.
- Use the existing SMTP transport where configured. Verify the sending identity and DNS authentication with the mailbox and domain owners. Use a controlled recipient isolated from participants. Record receipt, provider acceptance and message authentication results privately before enabling production delivery.
- The per-component endpoint is private. Keep public health responses limited to coarse status. An external monitor should capture failed requests even during a full database outage.

## Database recovery

- Confirm an existing recoverable production backup or export a consistent logical backup using the approved migration identity and certificate verification. Retain the export in encrypted storage with restricted access. Record checksum, timestamp and retention in the operator log.
- Restore into a separate recovery destination that has never served Preview or production traffic. Check migration history, data counts, foreign keys and browser grants, then smoke-test a synthetic login and attachments. Verify private object storage exports separately from the database. Keep production identities and data out of test fixtures and public logs.
- Confirm the prior deployment is available for rollback. Reverting app routing is independent of database recovery. The attachment migration is additive. Protect its data after rollback with the existing table grants.

## Hosts and accounts

- Verify the authoritative nameservers and provider's required CNAMEs immediately before adding each approved host. Keep the existing apex, www and mail records until rollout is authorized. Confirm CNAME, Vercel ownership, TLS, host routing, callback targets and canonical redirect direction. Ensure the reverse redirect is absent.
- Verify both TLS connection legs on isolated staging after enabling SSL enforcement and recycling the staging pooler. Use controlled fixture accounts, event membership and temporary staff grants. Exercise MFA, SSO, account restrictions, logout, revocation and cross-event boundaries. Remove controlled accounts and sessions after testing.
- Record backups, hosted results and owner approvals privately before merging or promoting. Email delivery and enrollment have independent release controls.
