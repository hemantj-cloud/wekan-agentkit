import { createWorker, OEM } from 'tesseract.js';
import workerPath from 'tesseract.js/dist/worker.min.js?url';
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url';
import language from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url';

// Bundle all OCR assets locally. No document or image is sent to an OCR service.
export async function englishWorker() {
  const langPath = new URL('.', new URL(language, location.href)).href;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<import('tesseract.js').Worker>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Text recognition timed out.')), 30000);
      createWorker('eng', OEM.LSTM_ONLY, {
        workerPath, corePath, langPath, workerBlobURL: false, cacheMethod: 'none', errorHandler: reject,
      }).then(resolve, reject);
    });
  } finally { clearTimeout(timer); }
}
