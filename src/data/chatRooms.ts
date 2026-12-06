/**
 * 반 톡 — 여러 단톡방 + 선생님 1:1 개인톡 (화면 미리보기 데이터)
 *
 * 회장님 지시(2026-12-06):
 *  - 반 톡(승인 시 자동 입장) / 교사 단톡방 / 학교 임원방 / 동아리·자율 방 / 선생님 1:1 개인톡
 *
 * 서버 저장은 아직 반 톡(`messages` 테이블)만 연결되어 있다.
 * 다른 방·개인톡은 `0007_parent_rooms_direct_chat.sql`(chat_rooms·chat_room_members·
 * direct_messages)을 적용한 뒤 이어서 연결할 예정이라, 지금은 화면 미리보기 데이터로 보여 준다.
 * 이름·대화는 전부 가상이며 실제 학생을 알아볼 수 있는 정보는 넣지 않는다.
 */

import type { ChatMessage, ClassChatNotice } from '../types';
import { chatMessages, classChatMemberCount, classChatNotice } from './sample';

export type ChatRoomKind = 'class' | 'teachers' | 'leadership' | 'club' | 'custom' | 'direct';

export interface DirectTeacher {
  id: string;
  name: string;
  /** '수학' · '담임 · 2학년 1반' 처럼 방 이름 아래에 보여 줄 설명 */
  subject: string;
}

export interface ChatRoom {
  id: string;
  kind: ChatRoomKind;
  /** 화면 제목·방 목록에 쓰는 이름 */
  name: string;
  /** 전환 바의 짧은 이름 */
  shortName: string;
  /** 방 설명 한 줄 */
  description: string;
  memberCount: number;
  /** 상단 고정 공지 (없으면 배너를 숨긴다) */
  notice: ClassChatNotice | null;
  messages: ChatMessage[];
  /** 1:1 방이면 상대 선생님 */
  teacher?: DirectTeacher;
  /** true면 이 방의 대화를 서버(chat_rooms·messages.room_id)에서 읽고 쓴다 */
  serverBacked?: boolean;
}

/** 선생님 1:1 개인톡을 열 수 있는 선생님 (가상) */
export const DIRECT_TEACHERS: DirectTeacher[] = [
  { id: 't-homeroom', name: '담임 선생님', subject: '담임 · 2학년 1반' },
  { id: 't-math', name: '이준호 선생님', subject: '수학' },
  { id: 't-korean', name: '김하늘 선생님', subject: '국어' },
];

/** 기본 단톡방 4개 — 반 톡만 서버와 연결된다 */
export const CHAT_ROOMS: ChatRoom[] = [
  {
    id: 'class',
    kind: 'class',
    name: '반 톡',
    shortName: '반 톡',
    description: '우리 반 학급 단톡',
    memberCount: classChatMemberCount,
    notice: classChatNotice,
    messages: chatMessages,
  },
  {
    id: 'teachers',
    kind: 'teachers',
    name: '교사 단톡방',
    shortName: '교사',
    description: '담임·교과 선생님 공지방 (학생은 읽기 전용)',
    memberCount: 10,
    notice: {
      id: 'cn-t',
      text: '기말고사 감독 시간표는 12/7(월) 교무실 게시판에 붙습니다.',
      author: '교무부',
      createdAt: '오늘 07:50',
    },
    messages: [
      {
        id: 'tc-1',
        authorId: 'u-teacher',
        authorName: '담임 선생님',
        role: 'teacher',
        text: '이번 주 수요일 6교시는 수학 보강으로 바뀌었어요. 학생들에게 시간표 앱으로 안내했습니다.',
        createdAt: '08:10',
        unread: 0,
      },
      {
        id: 'tc-2',
        authorId: 'u-teacher2',
        authorName: '과학 선생님',
        role: 'teacher',
        text: '화요일 2교시 과학 결강(출장) 건은 보강 없이 자습으로 진행합니다.',
        createdAt: '08:22',
        unread: 0,
      },
      {
        id: 'tc-3',
        authorId: 'u-me',
        authorName: '나',
        role: 'student',
        text: '네, 반 톡 공지에 정리해서 올리겠습니다.',
        createdAt: '08:31',
        isMine: true,
        unread: 2,
      },
    ],
  },
  {
    id: 'leaders',
    kind: 'leadership',
    name: '학교 임원방',
    shortName: '임원',
    description: '회장·부회장·반장 (선생님 초대)',
    memberCount: 12,
    notice: {
      id: 'cn-l',
      text: '12/18 과학 탐구 발표회 진행 순서를 금요일까지 정합니다.',
      author: '학생회',
      createdAt: '어제 18:20',
    },
    messages: [
      {
        id: 'ld-1',
        authorId: 'u-chair',
        authorName: '학생회장',
        role: 'leader',
        text: '이번 주 금요일 점심시간에 발표회 순서 회의 있어요. 각 반 반장은 5교시 쉬는 시간까지 알려 주세요.',
        createdAt: '12:32',
        unread: 4,
      },
      {
        id: 'ld-2',
        authorId: 'u-vice',
        authorName: '부회장',
        role: 'leader',
        text: '시청각실 예약은 제가 확인했습니다. 마이크 2개 사용 가능해요.',
        createdAt: '12:40',
        reactions: [{ emoji: '👍', count: 3 }],
      },
      {
        id: 'ld-3',
        authorId: 'u-me',
        authorName: '나',
        role: 'student',
        text: '2학년 1반은 발표 2팀이에요. 순서 정할 때 참고해 주세요.',
        createdAt: '13:05',
        isMine: true,
        unread: 3,
      },
    ],
  },
  {
    id: 'club',
    kind: 'club',
    name: '과학 탐구 동아리',
    shortName: '동아리',
    description: '동아리·자율 방',
    memberCount: 16,
    notice: {
      id: 'cn-c',
      text: '12/9(수)까지 탐구 보고서 초안 제출 — 동아리방 프린터 사용 가능.',
      author: '동아리 담당 선생님',
      createdAt: '오늘 08:00',
    },
    messages: [
      {
        id: 'cl-1',
        authorId: 'u-teacher3',
        authorName: '동아리 담당 선생님',
        role: 'teacher',
        text: '이번 주는 보고서 작성 주간입니다. 실험 사진은 공용 드라이브에 올려 주세요.',
        createdAt: '08:02',
        unread: 5,
      },
      {
        id: 'cl-2',
        authorId: 'u-student1',
        authorName: '김OO',
        role: 'student',
        text: '탐구 주제를 물의 전기 분해로 바꿔도 될까요?',
        createdAt: '08:15',
        mentions: ['동아리 담당 선생님'],
      },
      {
        id: 'cl-3',
        authorId: 'u-me',
        authorName: '나',
        role: 'student',
        text: '저는 기말고사 끝나고 모여서 발표 자료 만들면 좋겠어요.',
        createdAt: '08:20',
        isMine: true,
        unread: 2,
      },
    ],
  },
];

/** 선생님 1:1 방 — 처음에는 선생님 인사 한 줄만 있는 빈 방이다 */
export function directRoomOf(teacher: DirectTeacher): ChatRoom {
  return {
    id: `direct-${teacher.id}`,
    kind: 'direct',
    name: `${teacher.name} 1:1`,
    shortName: teacher.name.replace(' 선생님', ''),
    description: `${teacher.subject} · 상담 가능 시간에 답변`,
    memberCount: 2,
    notice: null,
    teacher,
    messages: [
      {
        id: `dm-${teacher.id}-1`,
        authorId: teacher.id,
        authorName: teacher.name,
        role: 'teacher',
        text: '개인톡으로 남겨 주세요. 근무시간에 확인하고 답변드릴게요.',
        createdAt: '08:30',
        unread: 0,
      },
      {
        id: `dm-${teacher.id}-2`,
        authorId: 'u-me',
        authorName: '나',
        role: 'student',
        text: '선생님, 기말고사 수학 범위에 이차함수 활용도 들어가나요?',
        createdAt: '18:42',
        isMine: true,
        unread: 1,
      },
      {
        id: `dm-${teacher.id}-3`,
        authorId: teacher.id,
        authorName: teacher.name,
        role: 'teacher',
        text: '네, 교과서 172~189쪽까지예요. 서술형 3문항도 함께 준비해 주세요.',
        createdAt: '18:55',
        unread: 0,
        reactions: [{ emoji: '❤️', count: 1, mine: true }],
      },
    ],
  };
}
