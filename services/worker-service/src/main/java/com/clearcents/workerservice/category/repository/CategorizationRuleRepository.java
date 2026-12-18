package com.clearcents.workerservice.category.repository;

import com.clearcents.workerservice.category.entity.CategorizationRule;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CategorizationRuleRepository extends JpaRepository<CategorizationRule, Long> {

    List<CategorizationRule> findAllByActiveTrueOrderByPriorityAscIdAsc();
}