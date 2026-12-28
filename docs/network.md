# VPC와 RDS 구축 기록

[README로 돌아가기](../README.md) · 2026.09.29 구축 일지와 09.30 통신 검증 기록

<a id="routes"></a>
## 서비스 경로와 관리 경로

웹 요청이 DB로 바로 들어가지 않도록 서울 리전의 두 가용 영역에 서브넷을 역할별로 나눴습니다. 초기 라우팅과 보안 그룹·네트워크 ACL을 구성하고, 팀의 서비스 연동 과정에서 접근 규칙을 함께 점검했습니다.

| 구간 | 배치와 접근 기준 |
| --- | --- |
| Public | 외부 ALB가 서비스 트래픽을 받고 Bastion은 관리 작업에 사용 |
| Private WEB | Apache가 외부 ALB에서 받은 요청을 내부 ALB로 전달 |
| Private WAS | Tomcat이 내부 ALB에서 받은 요청을 처리하고 DB에 연결 |
| Private DB | 두 가용 영역의 DB 서브넷으로 그룹을 만들고 RDS의 퍼블릭 액세스 비활성화 |

서비스에서 MySQL에 접속하는 주체는 WAS입니다. 관리 작업은 SSM으로 Bastion에 접속해 수행했습니다. DB 보안 그룹의 TCP 3306 인바운드에는 WAS와 Bastion의 보안 그룹만 허용했습니다.

<a id="endpoints"></a>
## NAT Gateway 없이 AWS 서비스에 연결하기

초기 패키지 설치에는 NAT Gateway를 사용했습니다. 운영 중 필요한 AWS API 호출을 VPC 내부 경로로 옮기고 평상시에는 NAT Gateway를 제거했습니다.

| 유형 | 대상 | 확인한 내용 |
| --- | --- | --- |
| Interface | SSM, SSMMessages, Secrets Manager, CloudWatch Logs, CloudWatch Monitoring | 서비스 DNS 이름이 엔드포인트의 사설 IP로 해석되는지 확인하고 TCP 443 연결 점검 |
| Gateway | S3 | 프라이빗 서브넷 라우팅 테이블에서 S3 관리형 접두사 목록이 Gateway Endpoint를 가리키는지 확인 |

### S3에서 AccessDenied가 나온 이유

AWS CLI로 버킷 목록을 요청하자 `s3:ListAllMyBuckets` 권한이 없어 `AccessDenied`가 반환됐습니다. 라우팅 테이블에서 S3 경로를 확인했고, 오류 응답을 통해 요청이 서비스에 도달했다는 점도 확인했습니다.

버킷 목록을 조회할 권한과 특정 객체를 읽을 권한은 별개입니다. 이 결과는 목록 조회가 거부됐다는 의미입니다. 특정 객체의 읽기 성공 여부는 해당 객체를 대상으로 따로 검증해야 합니다.

<a id="database"></a>
## RDS 접속과 계정 권한

| 확인 항목 | 직접 수행한 작업 |
| --- | --- |
| 전송 구간 보호 | 파라미터 그룹에 `require_secure_transport=ON` 적용 |
| 서버 신원 확인 | WAS에서 MySQL 클라이언트에 RDS CA 인증서를 지정하고 `VERIFY_IDENTITY` 모드로 접속 확인 |
| 계정 분리 | 관리 계정과 앱 계정을 구분하고 앱 계정에 `CREATE`, `DROP`, `ALTER` 권한을 부여하지 않음 |
| 초기화 | `schema.sql`과 `data.sql`로 테이블 7개 및 초기 데이터 구성 |

제가 확인한 TLS 접속은 WAS 호스트에서 실행한 MySQL 클라이언트 기준입니다. 애플리케이션의 JDBC 설정과 Secrets Manager 연동은 WAS 담당 팀원이 진행했습니다.

등록 데이터가 실제로 연결되는지는 [단일 등록 시험과 DB 대조](failover.md#smoke)에서 확인했습니다.
