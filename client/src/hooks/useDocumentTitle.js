import { useEffect } from 'react';

// Sets the browser tab title for the current page.
export default function useDocumentTitle(title) {
  useEffect(() => {
    if (title) document.title = title;
  }, [title]);
}
