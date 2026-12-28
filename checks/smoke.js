// 2026-10-05 스모크 테스트의 로컬 실습용 버전입니다.
// 전용 테스트 DB에 보호자 1명과 고양이 2마리를 생성합니다.
import http from 'k6/http';
import { check, fail } from 'k6';
import { Rate } from 'k6/metrics';

const registrationSuccess = new Rate('registration_success');

export const options = {
  maxRedirects: 0,
  vus: 1,
  iterations: 1,
  thresholds: {
    checks: ['rate==1'],
    http_req_failed: ['rate==0'],
    registration_success: ['rate==1'],
  },
};

const ORIGIN = 'http://127.0.0.1:8080';
const BASE = ORIGIN + '/petclinic';

function verify(ok, label, response) {
  const passed = check(ok, {
    [label]: (value) => value === true,
  });

  if (!passed) {
    console.error(
      `${label} 실패 / 상태코드: ${response ? response.status : '없음'}`
    );
    fail(label);
  }
}

function getPage(path, label) {
  const response = http.get(`${BASE}${path}`, {
    timeout: '30s',
    tags: { name: label },
  });
  verify(response.status === 200, label, response);
  return response;
}

function postForm(path, data, label) {
  const response = http.post(`${BASE}${path}`, data, {
    redirects: 0,
    timeout: '30s',
    headers: {
      Origin: ORIGIN,
      Referer: `${BASE}${path}`,
    },
    tags: { name: label },
  });

  verify(response.status === 302, label, response);
  return response;
}

function locationOf(response) {
  const key = Object.keys(response.headers).find(
    (name) => name.toLowerCase() === 'location'
  );
  return key ? response.headers[key] : '';
}

export default function () {
  let completed = false;

  try {
    // 매 실행마다 다른 보호자 식별자를 사용한다.
    const lastName = `smoke${Date.now()}`;
    const owner = {
      firstName: 'Demo',
      lastName: lastName,
      address: 'Example Road',
      city: 'seoul',
      telephone: '0000000000',
    };

    console.log(`테스트 보호자: Demo ${lastName}`);

    getPage('/', '홈페이지 조회');
    getPage('/owners/new', '보호자 등록 화면 조회');

    const savedOwner = postForm(
      '/owners/new',
      owner,
      '보호자 저장'
    );

    const ownerLocation = locationOf(savedOwner);
    const match = ownerLocation.match(
      /\/petclinic\/owners\/(\d+)\/?(?:[?#].*)?$/
    );

    verify(Boolean(match), '새 보호자 ID 추출', savedOwner);
    const ownerId = match[1];

    console.log(`새 보호자 ID: ${ownerId}`);
    getPage(`/owners/${ownerId}`, '등록된 보호자 상세 조회');

    const pets = [
      { id: '', name: 'SmokeCatA', birthDate: '2024/01/01', type: 'cat' },
      { id: '', name: 'SmokeCatB', birthDate: '2024/02/01', type: 'cat' },
    ];

    for (const pet of pets) {
      const path = `/owners/${ownerId}/pets/new`;

      getPage(path, `${pet.name} 등록 화면 조회`);
      const savedPet = postForm(path, pet, `${pet.name} 저장`);

      verify(
        locationOf(savedPet).replace(/\/$/, '') ===
          `/petclinic/owners/${ownerId}` ||
        locationOf(savedPet).replace(/\/$/, '') ===
          `${BASE}/owners/${ownerId}`,
        `${pet.name} 저장 후 같은 보호자로 이동`,
        savedPet
      );

      getPage(`/owners/${ownerId}`, `${pet.name} 저장 후 상세 조회`);
    }

    const detail = getPage(
      `/owners/${ownerId}`,
      '최종 보호자 상세 조회'
    );

    const text = detail.html().text().replace(/\s+/g, ' ');

    const expectedValues = [
      owner.firstName,
      owner.lastName,
      owner.address,
      owner.city,
      owner.telephone,
      'SmokeCatA',
      '2024-01-01',
      'SmokeCatB',
      '2024-02-01',
      'cat',
    ];

    for (const value of expectedValues) {
      verify(
        text.includes(value),
        `최종 상세 화면에 ${value} 표시`,
        detail
      );
    }

    completed = true;
    console.log(`등록 흐름 성공: ${BASE}/owners/${ownerId}`);
  } finally {
    registrationSuccess.add(completed);
  }
}
