import { Linking, Share } from 'react-native';

const APPS = ['whatsapp', 'whatsapp-smb']; // the second is WhatsApp Business on iPhone

// Opens WhatsApp with the message written, for the user to check and send.
// Without a number they choose the chat. Without WhatsApp they get the phone's
// share menu. Not wa.me links, which would put the message in a web address.
export const openWhatsApp = async (text, number) => {
  const query = `text=${encodeURIComponent(text)}${number ? `&phone=${number}` : ''}`;
  for (const app of APPS) {
    try {
      await Linking.openURL(`${app}://send?${query}`);
      return;
    } catch { /* not installed, so try the next one */ }
  }
  await Share.share({ message: text });
};
