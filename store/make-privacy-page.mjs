// Writes the privacy policy as a web page, for the link both stores ask for
import { writeFileSync } from 'node:fs';
import { getPrivacyPage } from './privacyPage.mjs';

writeFileSync(new URL('./privacy-policy.html', import.meta.url), getPrivacyPage());
