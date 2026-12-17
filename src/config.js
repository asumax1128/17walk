// ============================================================
//  Firebase 設定（オンライン対戦用）
//  Firebase コンソール → プロジェクトの設定 → マイアプリ の firebaseConfig をここに貼る。
//  Realtime Database を使うので databaseURL が必須。
//  （ここを空のままでも、ゲーム内の「設定」画面に貼り付ければその端末で使える）
// ============================================================
// 共円・CROWD READER・PROOF BLUFF と同じ asumath-games プロジェクトを使う（データは games/seventeen/rooms の下だけ）
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyC3__kwx4TH-ezcCCUWcb_J7PWZ7pDUjDc",
  authDomain: "asumath-games.firebaseapp.com",
  databaseURL: "https://asumath-games-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "asumath-games",
  storageBucket: "asumath-games.firebasestorage.app",
  messagingSenderId: "254715782397",
  appId: "1:254715782397:web:bda2fd2283b292db050a94",
};
