import { POLICY_DATE, PRIVACY_POLICY } from '../src/data/privacyPolicy.js';

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export const getPrivacyPage = () => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SmartBiz privacy policy</title>
<style>
body { font: 17px/1.6 system-ui, sans-serif; max-width: 42rem; margin: 0 auto; padding: 2rem 1.25rem; color: #1f2937; }
h1 { line-height: 1.2; }
h2 { font-size: 1.15rem; margin-top: 2rem; }
</style>
</head>
<body>
<h1>SmartBiz privacy policy</h1>
<p>Last updated ${POLICY_DATE}</p>
${PRIVACY_POLICY.map(({ title, text }) => `<h2>${escape(title)}</h2>\n<p>${escape(text)}</p>`).join('\n')}
</body>
</html>
`;
