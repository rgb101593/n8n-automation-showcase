# n8n Operations Showcase

A small portfolio of automation patterns for real-estate operations. The examples demonstrate how to turn recurring report deliveries into auditable results and how to tell a healthy delivery from a silent failure.

![Two workflow diagrams: weekly intake reconciles revisions and emits a receipt; delivery assurance checks expected occurrences against run and output evidence.](docs/workflow-overview.svg)

| Workflow | What it demonstrates | Example |
| --- | --- | --- |
| [Weekly property report intake](workflows/weekly-property-report-intake.json) | Validate property metrics, discard wrong reporting periods, suppress identical replays, select one latest revision per property, and block incomplete or ambiguous rollups. | [A ready receipt](examples/weekly-property-report-intake.json) with two fictional properties; a duplicate, a superseded revision and an earlier reporting period are all visible in the audit. |
| [Delivery assurance](workflows/delivery-assurance.json) | Join expected reporting occurrences to run and output evidence; distinguish no run, failed execution, missing output, intentional skip, grace window and late recovery. | [A delivery assessment](examples/delivery-assurance.json) where a successful retry is verified, one old run is unmatched, and an on-time success without a verified output is flagged. |

## Run in n8n

1. Download one of the workflow JSON files above. In a sandbox n8n instance, create a new workflow, open the canvas menu, and select **Import from File**. See [n8n’s import guide](https://docs.n8n.io/workflows/export-import/).
2. Select **Execute Workflow** and inspect the last Code node’s JSON output. The fixture is embedded in **Load fictional inputs**, so credentials, external connectors, network calls and automatic triggers are not needed.
3. Compare the result to the checked-in output. To test a failure case, remove a property’s deliveries or clear a matching `verifiedOutput` value from the embedded fixture and execute it again.

## Design decisions

- **Separate calculation from assurance.** The intake computes deterministic totals using integer cents and weighted occupancy. The delivery check evaluates whether the output was actually seen. A “succeeded” run alone is not a receipt.
- **Prevent misleading totals.** Missing properties and ambiguous latest revisions produce a blocked receipt without portfolio totals. Here replay detection is scoped to one execution; a live deployment would need durable deduplication and a distinct policy for updated revisions.
- **Key alerts to the occurrence.** An occurrence is keyed by workflow ID and expected UTC timestamp, not by run ID; retries are evidence for the same incident. The example emits candidates only. A production monitor would persist and close incidents on recovery and verify the artifact independently.
- **Keep the work inspectable.** The importable JSON is the canonical implementation. The fixtures, output examples and tests can be evaluated without deploying anything.

## Test without n8n

Run `npm test` with Node.js 20 or later; no packages are required. The tests extract and execute the JavaScript from the workflow JSON with a minimal n8n input stub and check graph safety, audit reasons and key failure cases. They do not certify n8n import/execution across versions.

## What is intentionally not included

These are clean-room illustrations, **not production exports**. Property names, IDs, financial amounts, timestamps and paths are fictional. The repo includes no customer files, company workflow definitions, credentials, vendor tenancy, endpoints, schedules or live operational state. Workflows do not send alerts, write files into external systems or publish anything.
