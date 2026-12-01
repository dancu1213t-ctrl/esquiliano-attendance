window.ProfileContacts = (() => {
  'use strict';
  const el = (id) => document.getElementById(id);
  let cache = new WeakMap(),
    profileId = '',
    dirty = false,
    profileReady = false,
    profileRequest = 0,
    personRequest = 0,
    personReady = false;

  async function load(client, force = false) {
    if (preview) return new Map();
    const previous = cache.get(client);
    if (!force && previous && Date.now() - previous.time < 30000) return previous.rows;
    const { data, error } = await client
      .from('att_profile_contacts')
      .select('id,company_email,personal_phone');
    if (error) throw error;
    const rows = new Map(data.map((row) => [row.id, row]));
    cache.set(client, { time: Date.now(), rows });
    return rows;
  }

  function validate(email, phone) {
    email = email.trim().toLowerCase();
    phone = phone.trim();
    if (email && !/^[^\s@]+@esquilianoconsulting\.com$/i.test(email))
      throw Error('Use your @esquilianoconsulting.com company email.');
    if (email.length > 254) throw Error('Email is too long.');
    const digits = phone.replace(/\D/g, '');
    if (phone && (!/^\+?[\d().\s-]{7,30}$/.test(phone) || digits.length < 7 || digits.length > 15))
      throw Error('Enter a valid phone number, including country code when needed.');
    return { company_email: email || null, personal_phone: phone || null };
  }

  async function save(id, email, phone, client) {
    const values = validate(email, phone);
    if (preview) throw Error('Preview only — contact details were not saved.');
    const { error } = await client
      .from('att_profile_contacts')
      .upsert({ id, ...values }, { onConflict: 'id' });
    if (error) throw error;
    cache = new WeakMap();
  }

  async function sync() {
    const id = currentProfile()?.id || '';
    if (profileId !== id) {
      dirty = false;
      profileReady = false;
      profileId = id;
      el('profileCompanyEmail').value = '';
      el('profilePersonalPhone').value = '';
      el('profileContactStatus').textContent = '';
    }
    el('profileContacts').classList.toggle('hidden', !id);
    if (!id || (dirty && profileReady)) return;
    const request = ++profileRequest,
      client = clientForProfile();
    el('profileContactsForm').querySelector('button[type="submit"]').disabled = !profileReady;
    try {
      const row = (await load(client)).get(id);
      if (request === profileRequest && currentProfile()?.id === id) {
        profileReady = true;
        el('profileContactsForm').querySelector('button[type="submit"]').disabled = false;
      }
      if (request !== profileRequest || currentProfile()?.id !== id || dirty) return;
      el('profileCompanyEmail').value = row?.company_email || '';
      el('profilePersonalPhone').value = row?.personal_phone || '';
    } catch {
      if (currentProfile()?.id === id)
        el('profileContactStatus').textContent =
          'Contact details could not load. Reopen Profile to retry.';
    }
  }

  async function fillPerson(id) {
    const request = ++personRequest;
    personReady = !id;
    for (const key of ['personCompanyEmail', 'personPersonalPhone']) {
      el(key).value = '';
      el(key).disabled = !!id;
    }
    if (!id) return;
    try {
      const row = (await load(adminClient, true)).get(id);
      if (request !== personRequest || el('personUid').value !== id) return;
      el('personCompanyEmail').value = row?.company_email || '';
      el('personPersonalPhone').value = row?.personal_phone || '';
      personReady = true;
    } catch {
      toast('Contact details could not load. Reopen this person to retry.');
    } finally {
      if (request === personRequest && personReady)
        for (const key of ['personCompanyEmail', 'personPersonalPhone']) el(key).disabled = false;
    }
  }

  async function savePerson(id) {
    validatePerson();
    await save(id, el('personCompanyEmail').value, el('personPersonalPhone').value, adminClient);
    if (currentProfile()?.id === id) {
      dirty = false;
      await sync();
    }
  }

  function validatePerson() {
    if (!personReady)
      throw Error('Contact details are still loading. Reopen the person and try again.');
    return validate(el('personCompanyEmail').value, el('personPersonalPhone').value);
  }

  function appendDetails(root, row) {
    if (!row?.company_email && !row?.personal_phone) return;
    const list = document.createElement('dl');
    list.className = 'loop-profile-contacts';
    for (const [label, value, scheme] of [
      ['Company email', row.company_email, 'mailto:'],
      ['Personal phone', row.personal_phone, 'tel:'],
    ]) {
      if (!value) continue;
      const term = document.createElement('dt'),
        detail = document.createElement('dd'),
        link = document.createElement('a');
      term.textContent = label;
      link.textContent = value;
      link.href = scheme + (scheme === 'tel:' ? value.replace(/[^\d+]/g, '') : value);
      detail.append(link);
      list.append(term, detail);
    }
    root.append(list);
  }

  for (const id of ['profileCompanyEmail', 'profilePersonalPhone'])
    el(id).addEventListener('input', () => {
      dirty = true;
    });
  el('profileContactsForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const id = currentProfile()?.id,
      client = clientForProfile(),
      button = event.submitter;
    if (!id || !profileReady) return;
    button.disabled = true;
    el('profileContactStatus').textContent = '';
    try {
      await save(id, el('profileCompanyEmail').value, el('profilePersonalPhone').value, client);
      if (currentProfile()?.id !== id) return;
      dirty = false;
      el('profileContactStatus').textContent = 'Contact details saved.';
      await sync();
      window.Loop?.show();
    } catch (error) {
      if (currentProfile()?.id === id)
        el('profileContactStatus').textContent = error.message || 'Contact details were not saved.';
    } finally {
      button.disabled = false;
    }
  });
  return { load, sync, fillPerson, savePerson, validatePerson, appendDetails, validate };
})();
