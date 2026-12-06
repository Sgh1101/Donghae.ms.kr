import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/**
 * 키보드가 올라와 있는지.
 *
 * 반 톡에서 쓰는 두 곳
 *  - 입력창 아래 여백: 키보드가 열리면 플로팅 탭바 자리(약 107pt)를 비울 필요가 없다
 *  - 플로팅 탭바: 안드로이드는 창이 줄어들면서 탭바가 키보드 위에 떠 버리므로 숨긴다
 * 웹에는 소프트 키보드 이벤트가 없으므로 항상 false.
 */
export function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    const show = Keyboard.addListener('keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return visible;
}
