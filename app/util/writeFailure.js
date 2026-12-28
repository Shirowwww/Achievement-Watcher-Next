'use strict';

// Errors cross IPC as their message, so the code is read out of the text.
const WRITE_FAILURE_RE = /\b(?:ENOSPC|EDQUOT|EACCES|EPERM|EROFS)\b/;

// The sentence for a full disk or a refused write, '' for any other error.
function writeFailureText(error, t) {
  if (!WRITE_FAILURE_RE.test(String(error || ''))) return '';
  return t('file-write-failed', 'The file could not be saved: the disk is full or writing was refused.', "Le fichier n'a pas pu être enregistré : le disque est plein ou l'écriture a été refusée.");
}

module.exports = { writeFailureText };
