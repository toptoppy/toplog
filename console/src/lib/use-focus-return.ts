import { useEffect, useRef, type RefObject } from 'react'

export function useFocusReturn(isOpen: boolean, returnFocusRef: RefObject<HTMLElement | null>) {
  const wasOpen = useRef(false)

  useEffect(() => {
    if (wasOpen.current && !isOpen) {
      returnFocusRef.current?.focus()
    }
    wasOpen.current = isOpen
  }, [isOpen, returnFocusRef])
}
