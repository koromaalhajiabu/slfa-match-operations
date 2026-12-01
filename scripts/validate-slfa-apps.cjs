const fs = require('node:fs');
const path = require('node:path');
const apps = [
  { dir: 'national-teams', title: 'SLFA National Teams Operations', ref: 'bixmywzrxunoaukavndh' },
  { dir: 'finance-development', title: 'SLFA Finance & Development Management', ref: 'wjgbifrzbepoylsesovg' }
];
for (const app of apps) {
  const htmlPath = path.join(app.dir, 'index.html');
  const configPath = path.join(app.dir, 'config.js');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const config = fs.readFileSync(configPath, 'utf8');
  const assurancePath = path.join('assurance-center.js');
  const assurance = fs.readFileSync(assurancePath, 'utf8');
  const workflowPath = path.join('workflow-center.js');
  const workflow = fs.readFileSync(workflowPath, 'utf8');
  if (!html.includes('../assurance-center.js')) throw new Error('Assurance Centre script not linked in ' + htmlPath);
  if (!assurance.includes('Security, Access & Recovery Assurance')) throw new Error('Assurance Centre content missing');
  if (!html.includes('../workflow-center.js')) throw new Error('Operations Workflow script not linked in ' + htmlPath);
  if (!workflow.includes('Operations Workflow')) throw new Error('Operations Workflow content missing');
  if (!html.includes('<title>' + app.title + '</title>')) throw new Error('Wrong title in ' + htmlPath);
  if (!config.includes(app.ref) || !config.includes('sb_publishable_')) throw new Error('Missing project URL or publishable key in ' + configPath);
  if (/service_role|sb_secret_/i.test(config)) throw new Error('A privileged key was found in ' + configPath);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
  if (!scripts.length) throw new Error('No inline application script found in ' + htmlPath);
  for (const [index, match] of scripts.entries()) {
    try { new Function(match[1]); }
    catch (error) { throw new Error(htmlPath + ' inline script ' + index + ': ' + error.message); }
  }
  if (app.dir === 'national-teams') {
    const broadcastMigration = path.join(app.dir, 'database', '20261201182322_nt_platform_broadcast_notifications.sql');
    const broadcastSql = fs.readFileSync(broadcastMigration, 'utf8');
    if (!html.includes('../workflow-center.js?v=2')) throw new Error('National Teams broadcast UI asset version is not updated');
    if (!workflow.includes('publish_nt_platform_broadcast') ||
        !workflow.includes('get_nt_platform_broadcast_history') ||
        !workflow.includes('mark_nt_notification_read') ||
        !workflow.includes('Broadcast Centre')) {
      throw new Error('National Teams broadcast interface or RPC references are missing');
    }
    for (const name of ['nt_platform_broadcasts','publish_nt_platform_broadcast','get_nt_platform_broadcast_history','mark_nt_notification_read']) {
      if (!broadcastSql.includes(name)) throw new Error('National Teams broadcast migration is missing ' + name);
    }
  }
  console.log('Validated ' + app.dir);
}
