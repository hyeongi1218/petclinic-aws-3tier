-- 로컬 스모크 테스트용 읽기 전용 예시. 아래 NULL을 k6가 출력한 보호자 ID로 바꾼다.
-- 보호자가 없으면 결과가 없고, 고양이가 없어도 보호자 행은 남는다.
SELECT o.id AS owner_id,
       COUNT(p.id) AS pet_count,
       SUM(CASE WHEN t.name = 'cat' AND p.name = 'SmokeCatA' THEN 1 ELSE 0 END) AS cat_a,
       SUM(CASE WHEN t.name = 'cat' AND p.name = 'SmokeCatB' THEN 1 ELSE 0 END) AS cat_b
FROM owners AS o
LEFT JOIN pets AS p ON p.owner_id = o.id
LEFT JOIN types AS t ON t.id = p.type_id
WHERE o.id = NULL
GROUP BY o.id;
