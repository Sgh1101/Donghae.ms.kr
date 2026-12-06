import { registerRootComponent } from 'expo';

import App from './App';

// registerRootComponent는 AppRegistry.registerComponent('main', () => App)를 호출합니다.
// Expo Go와 네이티브 빌드 모두에서 올바른 실행 환경이 잡히도록 이 파일을 통해 앱을 등록합니다.
registerRootComponent(App);
