# Deploy Daytrayd from GitHub

The workflow builds pull requests and pushes to main without Azure credentials. A manual run on main deploys the tested artifact. Set the **repository** variable `AUTO_DEPLOY=true` to also deploy pushes to main. Leave it unset for manual releases.

## One-time setup

Use a dedicated resource group. The group location determines the Flex Consumption, storage and monitoring region. Check Node 24 Flex availability there first. The static site defaults to East US 2. Review pricing and public data rights before deploying. The site and three read endpoints are public even with the timer disabled.

Run these commands once in Bash with Azure CLI, signed in to the intended subscription and authorized to create an Entra app and assign group roles. Replace the repository and location as needed. Save the IDs for reuse. Repeating app creation creates a separate identity.

```bash
set -euo pipefail
subject='repo:shamustastic@372482137/daytrayd@1518241942:environment:production'
group=daytrayd-production
scope=$(az group create -n "$group" -l eastus2 --query id -o tsv)
client=$(az ad app create --display-name daytrayd-actions --query appId -o tsv)
principal=$(az ad sp create --id "$client" --query id -o tsv)
az ad app federated-credential create --id "$client" --parameters "{
  \"name\":\"github-production\",
  \"issuer\":\"https://token.actions.githubusercontent.com\",
  \"subject\":\"$subject\",
  \"audiences\":[\"api://AzureADTokenExchange\"]
}"
az role assignment create --assignee-object-id "$principal" --assignee-principal-type ServicePrincipal \
  --role Contributor --scope "$scope"
echo "AZURE_CLIENT_ID=$client"
echo "AZURE_RESOURCE_GROUP=$group"
az account show --query '{AZURE_SUBSCRIPTION_ID:id,AZURE_TENANT_ID:tenantId}'
```

If Azure login fails with `AADSTS700213`, compare the `subject claim` in the GitHub Actions login log with the existing `github-production` credential in Entra. Verify the owner, repository and environment before updating the credential. Preserve both numeric IDs exactly as logged. Re-run the failed job after saving the change.

Ensure Microsoft.Web, Microsoft.Storage, Microsoft.Insights and Microsoft.OperationalInsights are registered in the subscription. Register Microsoft.CognitiveServices before enabling AI. The workflow uses the group-scoped identity via GitHub OIDC and retrieves the static site deployment token at runtime.

Create the GitHub environment **production**, restrict deployment branches to main and configure reviewers as needed. Add the four printed values as environment variables. Protect main and review workflow changes since the deployment identity can manage all resources and read keys in this group.

## First release and provider configuration

1. In Actions, choose **Azure CI and deployment**, then **Run workflow** on main. With just the four variables, expect an empty history and no working Yesterday view. The workflow checks history, CORS and the published API address. The job summary links to the site.
2. Add environment secrets `ALPACA_API_KEY` and `ALPACA_API_SECRET` for the calendar and feeds. Confirm Yesterday works after redeploying.
3. To provision Azure OpenAI, set environment variables `MODEL_NAME` and `MODEL_VERSION` to an available Chat Completions model supporting JSON objects and max_tokens. Optionally set `MODEL_LOCATION`. Check quota and data residency for GlobalStandard, capacity 1. Adjust the SKU and capacity defaults in infra/main.bicep if needed.
4. Set `ENABLE_SCHEDULER=true` and rerun only when ready for paid provider calls. Optional variables `IDEAS_PROMPT` and `IDEAS_PROMPT_VERSION` control ranking guidance. Keep credentials out of these variables. Check marketScheduler invocations in Application Insights and verify the next session's publication and results.

## Operations

Bicep owns the app settings. Portal edits can be overwritten. Storage and model keys are resolved by Azure during deployment. Keep the resource group stable to preserve the generated names and private history. The packages and daytrayd containers share the host account because the current storage adapter requires AzureWebJobsStorage. No database is provisioned.

To pause generation, set ENABLE_SCHEDULER to false and redeploy. Removing MODEL_NAME disconnects AI on redeployment. Incremental deployments leave previously created resources in place. For rollback, revert the faulty commit through main and deploy again. A failed frontend release can leave the new backend running. Rollback does not undo blob writes.

Before launch, configure spending alerts, rate limits and notifications for failures or missing publications and results. Application Insights collects telemetry but this template does not set alert recipients or enforce a spending cap.
