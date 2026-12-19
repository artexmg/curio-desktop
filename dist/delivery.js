(function (root) {
  'use strict';

  // The same file can be dragged from the reader or from the email preview.
  // Revoke it on every content change, including while a write is pending.
  function attach({dialog, file, mail, remember, save}) {
    const app = root.curioDesktop;
    const find = selector => dialog.querySelector(selector);
    const handle = find('#share-drag'), reader = find('#share-preview');
    const status = find('#share-status'), email = find('#share-email');
    const canDrag = !!app?.prepareDrag;
    let token, timer, revision = 0, panel;
    let hint = '';
    if (canDrag) {
      handle.hidden = false;
      find('#share-reader-label').hidden = true;
      handle.ondragstart = reader.ondragstart = drag;
      handle.onclick = () => { status.textContent = hint; };
    }

    function renderDrag() {
      if (!canDrag) return;
      handle.draggable = reader.draggable = !!token;
      handle.querySelector('span').textContent = hint;
      const attachment = panel?.querySelector('#email-file');
      if (attachment) {
        attachment.draggable = !!token;
        attachment.querySelector('small').textContent = token ? 'Drag to attach' : hint;
      }
    }

    function revoke() {
      revision++;
      clearTimeout(timer);
      if (token) void app.cancelDrag(token).catch(() => {});
      token = null;
    }

    function refresh(enabled) {
      email.disabled = !enabled;
      if (!canDrag) return;
      revoke();
      hint = enabled ? 'Preparing the HTML file…' : 'Waiting for your page';
      renderDrag();
      if (!enabled) return;
      const current = revision;
      timer = setTimeout(async () => {
        try {
          const next = await app.prepareDrag(file());
          if (current !== revision || !dialog.open) {
            await app.cancelDrag(next);
            return;
          }
          token = next;
          hint = 'Drop into WhatsApp, Telegram, Slack or another chat.';
          // Refresh a long-open dialog before the main process expires its file.
          timer = setTimeout(() => refresh(true), 270000);
        } catch {
          if (current !== revision) return;
          hint = 'Drag unavailable. Try Save a copy.';
        }
        renderDrag();
      }, 180);
    }

    function drag(event) {
      // Never let Chromium export an individual URL or thumbnail.
      event.preventDefault();
      event.stopPropagation();
      const current = token;
      const feedback = panel?.querySelector('#email-status') || status;
      if (!current || !dialog.open || dialog.inert) {
        feedback.textContent = hint;
        return;
      }
      // Start within the gesture. File generation finished before dragstart.
      app.startDrag(current).catch(() => false).then(started => {
        if (started) remember();
        else if (current === token) {
          feedback.textContent = 'Preparing a fresh file. Drag again in a moment.';
          refresh(true);
        }
      });
    }

    email.onclick = () => {
      if (panel || email.disabled) return;
      try {
        const data = mail();
        const body = root.MimatiMail.preview(data);
        panel = document.createElement('dialog');
        panel.id = 'email-dialog';
        panel.setAttribute('aria-labelledby', 'email-heading');
        panel.innerHTML = `
          <div class="dialog-top">
            <h2 id="email-heading">Email preview</h2>
            <button id="email-close" class="icon-button" aria-label="Back to sharing">×</button>
          </div>
          <div id="email-preview" tabindex="0" aria-label="Message body"></div>
          <div class="email-actions">
            <div id="email-file">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m20.5 11.5-9 9a6 6 0 0 1-8.5-8.5L13 2a4 4 0 1 1 5.7 5.7l-10 10a2 2 0 1 1-2.8-2.8L15 5.8"/></svg>
              <strong></strong><small>Full collection</small>
            </div>
            <p id="email-status" role="status"></p>
            <div class="email-buttons">
              <button class="text-button" id="email-save">Save a copy</button>
              <button class="secondary-button" id="email-copy">Copy preview</button>
              <button class="primary-button" id="email-open">Open draft</button>
            </div>
          </div>`;
        const modal = panel;
        const get = selector => modal.querySelector(selector);
        const open = get('#email-open'), copy = get('#email-copy'), feedback = get('#email-status');
        const fallback = canDrag ? 'Paste into your email, then drag the HTML file above into the same draft.'
          : 'Paste into your email, then save and attach the HTML file.';
        const attachment = get('#email-file');
        attachment.querySelector('strong').textContent = root.CurioModel.shareFilename(data.title);
        if (canDrag) attachment.ondragstart = drag;
        renderDrag();
        get('#email-preview').innerHTML = body.html;
        if (app?.emailDraft) {
          const client = app.platform === 'win32' ? 'classic Outlook' : 'your mail app';
          feedback.textContent = 'Open a draft in ' + client + ' with this preview and the full collection attached.';
          if (app.platform === 'win32') open.textContent = 'Open in Outlook';
        } else {
          open.remove();
          copy.className = 'primary-button';
          feedback.textContent = 'Copy the preview and attach the full collection to your email.';
        }

        async function action(button, task, failure) {
          if (modal.inert) return;
          modal.inert = true;
          try {
            if (await task()) remember();
          } catch {
            feedback.textContent = failure;
          } finally {
            modal.inert = false;
            button.focus({preventScroll:true});
          }
        }
        open.onclick = () => action(open, async () => {
          feedback.textContent = 'Opening draft…';
          const result = await app.emailDraft({...file(), preview:data});
          if (!result?.opened) throw Error();
          feedback.textContent = 'Check the draft and attachment before sending. If the preview is missing, use Copy preview.';
          return true;
        }, 'Couldn’t open a draft. Use Copy preview, then attach the HTML file above.');
        copy.onclick = () => action(copy, async () => {
          if (app?.copyEmail) await app.copyEmail(data);
          else await navigator.clipboard.write([new ClipboardItem({
            'text/html':new Blob([body.html], {type:'text/html'}),
            'text/plain':new Blob([body.text], {type:'text/plain'})
          })]);
          feedback.textContent = fallback;
          return true;
        }, 'Couldn’t copy automatically. Select and copy the preview above, then attach the HTML file.');
        get('#email-save').onclick = event => action(event.currentTarget, async () => {
          const result = await save();
          feedback.textContent = result.canceled ? 'Save canceled.' : 'Attach the saved HTML file to your email.';
          return !result.canceled;
        }, 'Couldn’t save the file. Check the file size and destination.');
        modal.onkeydown = event => event.stopPropagation();
        modal.oncancel = event => { if (modal.inert) event.preventDefault(); };
        get('#email-close').onclick = () => modal.close();
        modal.onclose = () => { modal.remove(); panel = null; };
        document.body.append(modal);
        modal.showModal();
      } catch {
        panel?.remove();
        panel = null;
        status.textContent = 'Couldn’t prepare the email preview. Check the selected links.';
      }
    };

    return {refresh, dispose() { revoke(); panel?.close(); }};
  }
  root.MimatiDelivery = Object.freeze({attach});
})(globalThis);
