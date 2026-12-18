package com.clearcents.apiservice.category.mapper;

import com.clearcents.apiservice.category.dto.CategoryResponse;
import com.clearcents.apiservice.category.entity.Category;
import org.springframework.stereotype.Component;

@Component
public class CategoryMapper {

    public CategoryResponse toResponse(Category category) {
        return new CategoryResponse(category.getId(), category.getName());
    }
}