export const groups = [
  { name: 'AI models & applications', companies: [
    ['ANT', 'Anthropic', 'Builds the Claude family of AI models and coding tools.'],
    ['AI', 'C3.ai', 'Builds AI applications for enterprise operations.'],
    ['SOUN', 'SoundHound AI', 'Brings voice assistants to cars and restaurants.'],
    ['BBAI', 'BigBear.ai', 'Uses AI to support decisions in defense and logistics.'],
    ['TEM', 'Tempus AI', 'Analyzes clinical and molecular data for precision medicine.'],
    ['RXRX', 'Recursion', 'Uses machine learning to discover potential medicines.']
  ] },
  { name: 'Chipmakers', companies: [
    ['NVDA', 'NVIDIA', 'Designs GPUs for training and running AI models.'],
    ['AMD', 'AMD', 'Designs accelerators and server processors for AI workloads.'],
    ['AVGO', 'Broadcom', 'Designs custom AI accelerators and networking chips.'],
    ['MRVL', 'Marvell', 'Builds custom silicon and optical links for AI clusters.'],
    ['MU', 'Micron', 'Supplies high-bandwidth memory for AI accelerators.'],
    ['TSM', 'TSMC', 'Manufactures and packages advanced chips for other designers.']
  ] },
  { name: 'Data center infrastructure', companies: [
    ['EQIX', 'Equinix', 'Operates data centers that connect networks and cloud providers.'],
    ['DLR', 'Digital Realty', 'Provides data center space and power for large computing clusters.'],
    ['VRT', 'Vertiv', 'Supplies power systems and liquid cooling for dense server racks.'],
    ['MOD', 'Modine', 'Builds cooling systems that remove heat from data centers.'],
    ['ETN', 'Eaton', 'Distributes and protects electrical power in data centers.'],
    ['ANET', 'Arista Networks', 'Connects AI servers with high-speed Ethernet switches.']
  ] }
];

export const watchlist = groups.flatMap(group => group.companies.map(([symbol, name, role]) =>
  ({ symbol, name, role, group: group.name })));
export const SYMBOLS = watchlist.map(company => company.symbol);
