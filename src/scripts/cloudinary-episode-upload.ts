import {
  isCloudinaryUploadSignature,
  uploadEpisodeMp4,
} from '../lib/cloudinary-episode-upload';

type StatusTone = 'idle' | 'success' | 'error';

document.querySelectorAll<HTMLFormElement>('[data-cloudinary-episode-upload]').forEach((form) => {
  const sourceInputs = Array.from(form.querySelectorAll<HTMLInputElement>('[data-video-source]'));
  const uploadPanel = form.querySelector<HTMLElement>('[data-video-upload-panel]');
  const fileInput = form.querySelector<HTMLInputElement>('[data-cloudinary-video-file]');
  const uploadButton = form.querySelector<HTMLButtonElement>('[data-cloudinary-upload-button]');
  const progressPanel = form.querySelector<HTMLElement>('[data-cloudinary-upload-progress]');
  const progressBar = form.querySelector<HTMLElement>('[data-cloudinary-upload-progress-bar]');
  const progressPercent = form.querySelector<HTMLElement>('[data-cloudinary-upload-progress-percent]');
  const status = form.querySelector<HTMLElement>('[data-cloudinary-upload-status]');
  const urlInput = form.querySelector<HTMLInputElement>('[data-video-url-input]');
  const typeInput = form.querySelector<HTMLSelectElement>('select[name="type"]');

  if (
    !uploadPanel ||
    !fileInput ||
    !uploadButton ||
    !progressPanel ||
    !progressBar ||
    !progressPercent ||
    !status ||
    !urlInput ||
    !typeInput
  ) {
    return;
  }

  const uploadPanelEl = uploadPanel;
  const fileInputEl = fileInput;
  const uploadButtonEl = uploadButton;
  const progressPanelEl = progressPanel;
  const progressBarEl = progressBar;
  const progressPercentEl = progressPercent;
  const statusEl = status;
  const urlInputEl = urlInput;
  const typeInputEl = typeInput;

  let source: 'url' | 'upload' = 'url';
  let uploading = false;

  function setStatus(text: string, tone: StatusTone) {
    statusEl.textContent = text;
    statusEl.classList.toggle('text-red-300', tone === 'error');
    statusEl.classList.toggle('text-emerald-300', tone === 'success');
  }

  function updateProgress(percent: number, tone: StatusTone = 'idle') {
    const value = Math.max(0, Math.min(100, Math.round(percent)));
    progressPanelEl.hidden = false;
    progressPanelEl.setAttribute('aria-valuenow', String(value));
    progressBarEl.style.width = `${value}%`;
    progressBarEl.classList.toggle('bg-gradient-to-r', tone === 'idle');
    progressBarEl.classList.toggle('from-violet-500', tone === 'idle');
    progressBarEl.classList.toggle('to-fuchsia-500', tone === 'idle');
    progressBarEl.classList.toggle('bg-emerald-500', tone === 'success');
    progressBarEl.classList.toggle('bg-red-500', tone === 'error');
    progressPercentEl.textContent = `${value}%`;
    progressPercentEl.classList.toggle('text-violet-300', tone === 'idle');
    progressPercentEl.classList.toggle('text-emerald-300', tone === 'success');
    progressPercentEl.classList.toggle('text-red-300', tone === 'error');
  }

  function applySource() {
    const uploadMode = source === 'upload';
    uploadPanelEl.hidden = !uploadMode;
    urlInputEl.readOnly = uploadMode;

    if (uploadMode) {
      typeInputEl.value = 'mp4';
      typeInputEl.disabled = true;
    } else {
      typeInputEl.disabled = false;
    }
  }

  async function startUpload() {
    const file = fileInputEl.files?.[0];
    if (!file) {
      setStatus(form.dataset.selectFileText ?? 'Choose an MP4 file first.', 'error');
      return;
    }
    if (uploading) return;

    uploading = true;
    uploadButtonEl.disabled = true;
    fileInputEl.disabled = true;
    sourceInputs.forEach((input) => {
      input.disabled = true;
    });
    updateProgress(0, 'idle');
    setStatus(form.dataset.uploadingText ?? 'Uploading MP4 to Cloudinary...', 'idle');

    try {
      const signatureResponse = await fetch('/admin/episode/upload-signature', {
        method: 'POST',
        headers: { Accept: 'application/json' },
      });
      const signatureData: unknown = await signatureResponse.json();

      if (!signatureResponse.ok) {
        const message =
          typeof signatureData === 'object' &&
          signatureData !== null &&
          'error' in signatureData &&
          typeof signatureData.error === 'string'
            ? signatureData.error
            : `Could not prepare Cloudinary upload (${signatureResponse.status}).`;
        throw new Error(message);
      }

      if (!isCloudinaryUploadSignature(signatureData)) {
        throw new Error('The server returned invalid Cloudinary upload credentials.');
      }

      const secureUrl = await uploadEpisodeMp4(file, signatureData, {
        onProgress: (percent) => {
          updateProgress(percent, 'idle');
          if (percent >= 100) {
            setStatus(
              form.dataset.processingText ?? 'Processing video on Cloudinary...',
              'idle',
            );
          }
        },
      });

      urlInputEl.value = secureUrl;
      typeInputEl.value = 'mp4';
      updateProgress(100, 'success');
      setStatus(
        form.dataset.uploadedText ?? 'Upload complete. Save the episode to keep the URL.',
        'success',
      );
    } catch (error) {
      updateProgress(Number.parseInt(progressPercentEl.textContent ?? '0', 10) || 0, 'error');
      setStatus(
        error instanceof Error
          ? error.message
          : form.dataset.uploadFailedText ?? 'Video upload failed.',
        'error',
      );
    } finally {
      uploading = false;
      uploadButtonEl.disabled = false;
      fileInputEl.disabled = false;
      sourceInputs.forEach((input) => {
        input.disabled = false;
      });
    }
  }

  sourceInputs.forEach((input) => {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      source = input.value === 'upload' ? 'upload' : 'url';
      applySource();
    });
  });

  const checkedSource = sourceInputs.find((input) => input.checked);
  if (checkedSource) {
    source = checkedSource.value === 'upload' ? 'upload' : 'url';
  }
  applySource();

  fileInputEl.addEventListener('change', () => {
    if (fileInputEl.files?.[0]) void startUpload();
  });

  form.addEventListener('submit', (event) => {
    if (uploading) {
      event.preventDefault();
      return;
    }

    if (source === 'upload' && !urlInputEl.value.trim()) {
      event.preventDefault();
      setStatus(
        form.dataset.uploadRequiredText ?? 'Upload an MP4 file first or choose Video URL.',
        'error',
      );
    }
  });

  uploadButtonEl.addEventListener('click', () => {
    void startUpload();
  });
});
