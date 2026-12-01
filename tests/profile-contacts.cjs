const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('../tmp/test-runtime/node_modules/jsdom');
const dom = new JSDOM(
  `
  <article id="profileContacts"><form id="profileContactsForm">
    <input id="profileCompanyEmail"><input id="profilePersonalPhone">
    <button type="submit">Save</button><p id="profileContactStatus"></p>
  </form></article>
  <input id="personUid"><input id="personCompanyEmail"><input id="personPersonalPhone">
  <div id="details"></div>`,
  { runScripts: 'outside-only' },
);
const w = dom.window;
let profile = { id: 'self' },
  reads = 0,
  saved;
const rows = [
  { id: 'self', company_email: 'staff@esquilianoconsulting.com', personal_phone: '+501 600 0000' },
];
const client = {
  from(table) {
    assert.equal(table, 'att_profile_contacts');
    return {
      select: async () => {
        reads++;
        return { data: rows };
      },
      upsert: async (value) => {
        saved = value;
        return {};
      },
    };
  },
};
w.preview = false;
w.adminClient = client;
w.currentProfile = () => profile;
w.clientForProfile = () => client;
w.toast = () => {};
w.eval(fs.readFileSync(__dirname + '/../profile-contacts.js', 'utf8'));
const contacts = w.ProfileContacts;
const field = (id) => w.document.getElementById(id);
(async () => {
  await contacts.sync();
  assert.equal(field('profileCompanyEmail').value, rows[0].company_email);
  assert.equal(field('profilePersonalPhone').value, rows[0].personal_phone);
  assert.equal(field('profileContactsForm').querySelector('button').disabled, false);
  await contacts.load(client);
  assert.equal(reads, 1, 'polls reuse the contact cache');
  field('profilePersonalPhone').value = '600-1234';
  field('profilePersonalPhone').dispatchEvent(new w.Event('input'));
  await contacts.sync();
  assert.equal(field('profilePersonalPhone').value, '600-1234', 'refresh preserves unsaved input');
  assert.throws(() => contacts.validate('staff@gmail.com', ''), /company email/);
  assert.throws(() => contacts.validate('', 'abc1234'), /valid phone/);
  assert.equal(
    contacts.validate(' STAFF@ESQUILIANOCONSULTING.COM ', '').company_email,
    'staff@esquilianoconsulting.com',
  );
  assert.equal(
    contacts.validate('', '').personal_phone,
    null,
    'blank values clear optional details',
  );
  field('personUid').value = 'self';
  await contacts.fillPerson('self');
  assert.equal(field('personCompanyEmail').value, rows[0].company_email);
  field('personPersonalPhone').value = '+501 600 1234';
  await contacts.savePerson('self');
  assert.equal(saved.id, 'self');
  assert.equal(saved.personal_phone, '+501 600 1234');
  assert.deepEqual(Object.keys(saved).sort(), ['company_email', 'id', 'personal_phone']);
  contacts.appendDetails(field('details'), rows[0]);
  const links = field('details').querySelectorAll('a');
  assert.equal(links[0].getAttribute('href'), 'mailto:staff@esquilianoconsulting.com');
  assert.equal(links[1].getAttribute('href'), 'tel:+5016000000');
  profile = null;
  await contacts.sync();
  assert(field('profileContacts').classList.contains('hidden'));
  assert.equal(field('profileCompanyEmail').value, '', 'sign-out clears contact inputs');
  console.log(
    'Contact profile passed: persistence payload, admin prefill, validation, safe links, caching, draft preservation and sign-out reset.',
  );
  dom.window.close();
})().catch((error) => {
  console.error(error);
  dom.window.close();
  process.exitCode = 1;
});
