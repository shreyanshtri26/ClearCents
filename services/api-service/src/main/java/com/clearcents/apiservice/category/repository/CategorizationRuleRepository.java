package com.clearcents.apiservice.category.repository;

import com.clearcents.apiservice.category.entity.CategorizationRule;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CategorizationRuleRepository extends JpaRepository<CategorizationRule, Long> {

    @EntityGraph(attributePaths = "category")
    List<CategorizationRule> findAllByActiveTrueOrderByPriorityAscIdAsc();
}