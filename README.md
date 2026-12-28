# PetClinic · AWS 3-Tier 인프라와 RDS 장애 조치 검증

**홍현기** · VPC 설계 및 구축, RDS 보안 설정, 장애 조치 시험 담당  
새싹(SeSAC) × 베스핀글로벌 중간 프로젝트 · AWSome 1팀 · 5인 · 2026.09.21 ~ 10.14

고양이 무료 예방접종 접수가 몰리는 상황을 가정해 팀원들과 Spring PetClinic을 AWS에 배포했습니다. **등록 도중 DB가 전환되면 보호자와 고양이 정보가 어디까지 저장될까?** 이 질문에 답하기 위해 저는 보호자 한 명과 고양이 두 마리를 등록한 뒤 상세 화면까지 확인하고, 시험 종료 후 DB 기록과 대조했습니다.

[![등록 2,401건 중 성공 2,260건, 실패 141건. 실패 중 16건은 보호자만, 1건은 고양이 한 마리까지 저장](docs/results.png)](docs/failover.md)

[장애 조치 시험 보고서](docs/failover.md) · [네트워크 및 DB 구축 기록](docs/network.md) · [k6 스모크 테스트](checks/smoke.js) · [DB 검증 SQL](checks/verify.sql)

## 내가 맡은 일

| 담당 영역 | 직접 수행한 작업 | 검증 근거 |
| --- | --- | --- |
| VPC | 서울 리전의 두 가용 영역에 역할별 서브넷을 나누고 라우팅과 초기 접근 규칙 구성 | [서비스와 관리 경로](docs/network.md#routes) |
| VPC Endpoint | 평상시 NAT Gateway 없이 AWS 서비스를 사용하도록 Interface Endpoint 5개와 S3 Gateway Endpoint 구성 | [DNS·HTTPS·IAM 확인](docs/network.md#endpoints) |
| RDS MySQL | 외부 접속 차단, TLS 강제, 관리 계정과 앱 계정 분리, 초기 테이블과 데이터 적재 | [접속과 권한 검증](docs/network.md#database) |
| 장애 조치 | k6로 등록 과정을 검증하고 Multi-AZ 전환 전후의 실패 단계와 DB 저장 상태 분석 | [시험 결과](docs/failover.md) · [실패 단계별 집계](docs/failure-stages.csv) |

## 팀이 함께 구축한 서비스

```mermaid
flowchart TB
    user["접수 사용자"] --> cf["CloudFront · 정적 파일 캐시"]
    dns["Route 53"] -. DNS .-> cf
    subgraph vpc["서울 리전 VPC · 가용 영역 2개"]
        alb["외부 ALB · Public"]
        web["WEB · Apache / Auto Scaling"]
        inner["내부 ALB"]
        was["WAS · Tomcat / Spring PetClinic / Auto Scaling"]
        db[("RDS MySQL · Multi-AZ")]
        admin["관리용 Bastion"]
        ep["VPC Endpoints"]
        alb --> web --> inner --> was
        was -->|TLS 3306| db
        admin -.->|관리 접속| db
        web -.-> ep
        was -.-> ep
    end
    cf -->|동적 등록 요청| alb
    ep -.-> services["SSM · Secrets Manager · CloudWatch · S3"]
    classDef focus fill:#d5f6ee,stroke:#127768,color:#0c413c,stroke-width:2px
    class db,ep focus
```

팀은 정적 파일에 캐시를 적용하고 등록 요청은 WEB과 WAS를 거쳐 DB로 전달했습니다. WEB·WAS 배포와 Auto Scaling, JDBC와 Secrets Manager 연동, CloudWatch 모니터링과 알림은 팀원들이 담당했습니다. 팀 부하 시험에서는 WAS가 **2대에서 4대로 늘었다가 다시 2대로 줄어드는 과정**을 확인했습니다.

## 장애 조치 이후 무엇을 확인했나

1. **DB 전환** · 주 DB가 서울 리전의 다른 가용 영역으로 이동했습니다. RDS 시작·완료 알림 간격은 29.905초였습니다. 사용자에게 오류가 발생한 시간은 이 수치만으로 계산할 수 없습니다.
2. **서비스 회복** · 두 WAS의 Tomcat을 재시작하지 않고 등록이 정상화됐습니다. 전환 후 안정 구간 5분 동안 신규 등록 1,500건이 모두 성공했습니다.
3. **데이터 상태** · DB에 남은 보호자는 2,277명이었고, 고양이 두 마리까지 등록된 보호자는 2,260명이었습니다. 차이가 난 **17건**은 실패한 등록에서 일부 정보가 남은 경우였습니다.

이 결과를 보고 재시도 설계의 기준을 세웠습니다. 보호자 저장부터 다시 시작하면 중복을 만들 수 있으므로, 다음 시험에서는 요청별 식별자로 기존 등록을 찾고 누락된 고양이만 추가하는 방식을 검증하고 싶습니다.

---

이 저장소는 개인 구축 일지와 팀 발표 자료를 바탕으로 작성한 포트폴리오입니다. 시험 수치는 당시 집계이며, 공개용 그래프와 SQL은 기록을 바탕으로 다시 만들었습니다. 실제 접속 정보와 내부 문서 링크는 제외했습니다.
