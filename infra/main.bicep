targetScope = 'resourceGroup'

param location string = resourceGroup().location
param webLocation string = 'eastus2'
param enableScheduler bool = false
@secure()
param alpacaKey string = ''
@secure()
param alpacaSecret string = ''
param modelName string = ''
param modelVersion string = ''
param modelLocation string = location
param modelSku string = 'GlobalStandard'
@minValue(1)
param capacity int = 1
param guidance string = ''
param promptVersion string = 'default-v1'

var name = 'daytrayd${uniqueString(resourceGroup().id)}'
var useAI = !empty(modelName)

resource web 'Microsoft.Web/staticSites@2023-12-01' = {
  name: name
  location: webLocation
  sku: {
    name: 'Free'
    tier: 'Free'
  }
  properties: {
    allowConfigFileUpdates: false
  }
}

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: name
  location: location
  kind: 'StorageV2'
  sku: { name: 'Standard_LRS' }
  properties: {
    allowBlobPublicAccess: false
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
  }
  resource blobs 'blobServices' = {
    name: 'default'
    properties: {
      deleteRetentionPolicy: {
        enabled: true
        days: 7
      }
    }
    resource containers 'containers' = [for container in ['packages', 'daytrayd']: {
      name: container
      properties: { publicAccess: 'None' }
    }]
  }
}

resource logs 'Microsoft.OperationalInsights/workspaces@2023-09-01' = {
  name: name
  location: location
  properties: {
    sku: { name: 'PerGB2018' }
    retentionInDays: 30
  }
}

resource insights 'Microsoft.Insights/components@2020-02-02' = {
  name: name
  location: location
  kind: 'web'
  properties: {
    Application_Type: 'web'
    WorkspaceResourceId: logs.id
  }
}

resource ai 'Microsoft.CognitiveServices/accounts@2024-10-01' = if (useAI) {
  name: name
  location: modelLocation
  kind: 'OpenAI'
  sku: { name: 'S0' }
  properties: { customSubDomainName: name }
}

resource model 'Microsoft.CognitiveServices/accounts/deployments@2024-10-01' = if (useAI) {
  parent: ai
  name: 'ideas'
  sku: {
    name: modelSku
    capacity: capacity
  }
  properties: {
    model: {
      format: 'OpenAI'
      name: modelName
      version: modelVersion
    }
  }
}

resource plan 'Microsoft.Web/serverfarms@2024-04-01' = {
  name: name
  location: location
  kind: 'functionapp'
  sku: {
    name: 'FC1'
    tier: 'FlexConsumption'
  }
  properties: { reserved: true }
}

var origin = 'https://${web.properties.defaultHostname}'
var settings = {
  AzureWebJobsStorage: 'DefaultEndpointsProtocol=https;AccountName=${storage.name};AccountKey=${storage.listKeys().keys[0].value};EndpointSuffix=${environment().suffixes.storage}'
  APPLICATIONINSIGHTS_CONNECTION_STRING: insights.properties.ConnectionString
  'AzureWebJobs.marketScheduler.Disabled': enableScheduler ? 'false' : 'true'
  ALPACA_API_KEY: alpacaKey
  ALPACA_API_SECRET: alpacaSecret
  AZURE_OPENAI_ENDPOINT: useAI ? ai!.properties.endpoint : ''
  AZURE_OPENAI_API_KEY: useAI ? ai!.listKeys().key1 : ''
  AZURE_OPENAI_DEPLOYMENT: useAI ? model.name : ''
  IDEAS_PROMPT: guidance
  IDEAS_PROMPT_VERSION: promptVersion
}

resource app 'Microsoft.Web/sites@2024-04-01' = {
  name: name
  location: location
  kind: 'functionapp,linux'
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    functionAppConfig: {
      runtime: {
        name: 'node'
        version: '24'
      }
      deployment: {
        storage: {
          type: 'blobContainer'
          value: '${storage.properties.primaryEndpoints.blob}packages'
          authentication: {
            type: 'StorageAccountConnectionString'
            storageAccountConnectionStringName: 'AzureWebJobsStorage'
          }
        }
      }
      scaleAndConcurrency: {
        maximumInstanceCount: 40
        instanceMemoryMB: 2048
      }
    }
    siteConfig: {
      minTlsVersion: '1.2'
      ftpsState: 'Disabled'
      cors: { allowedOrigins: [origin] }
      appSettings: map(items(settings), setting => {
        name: setting.key
        value: setting.value
      })
    }
  }
  dependsOn: [
    storage::blobs::containers
  ]
}

output appName string = app.name
output webOrigin string = origin
output apiBase string = 'https://${app.properties.defaultHostName}/api'
